import api, { route } from '@forge/api';
import { findUrlInAdf } from './url';

const PROPERTY = 'launch-guard-report';
const TASK_PREFIX = '[Launch Guard]';
// The app speaks English, so ask Jira for English names on every site.
const JSON_HEADERS = {
  Accept: 'application/json',
  'Content-Type': 'application/json',
  'Accept-Language': 'en-US',
  'X-Force-Accept-Language': 'true',
};
// Jira does not translate the status names of linked issues, but the category key is always the same.
const STAGES = { new: 'To Do', indeterminate: 'In Progress', done: 'Done' };

// Every call runs as the current user, so Jira permissions always apply.
async function jira(path, options = {}) {
  const response = await api.asUser().requestJira(path, { headers: JSON_HEADERS, ...options });
  if (response.ok) return response.status === 204 ? null : response.json().catch(() => null);
  const body = await response.text();
  console.error(`Jira request failed: ${response.status}`, body.slice(0, 500));
  const error = new Error(
    response.status === 404
      ? 'Jira issue not found, or you do not have access to it.'
      : `Jira refused the request (HTTP ${response.status}).`
  );
  error.status = response.status;
  throw error;
}

const isOpen = (issue) => issue.fields?.status?.statusCategory?.key !== 'done';

const toItem = (issue) => ({
  key: issue.key,
  summary: issue.fields?.summary || '',
  status: issue.fields?.status?.name || '',
  stage: STAGES[issue.fields?.status?.statusCategory?.key] || '',
});

/** Reads the campaign issue: its link, open blockers and open subtasks. */
export async function readCampaign(issueKey) {
  const issue = await jira(route`/rest/api/3/issue/${issueKey}?fields=summary,description,issuelinks,subtasks,project`);
  const { fields } = issue;
  const blockedBy = (fields.issuelinks || [])
    .filter((link) => link.inwardIssue && /blocked by/i.test(link.type?.inward || ''))
    .map((link) => link.inwardIssue);
  return {
    key: issue.key,
    summary: fields.summary,
    projectId: fields.project.id,
    projectKey: fields.project.key,
    landingUrl: findUrlInAdf(fields.description),
    openBlockers: [...blockedBy, ...(fields.subtasks || [])].filter(isOpen).map(toItem),
  };
}

export async function readReport(issueKey) {
  try {
    const property = await jira(route`/rest/api/3/issue/${issueKey}/properties/${PROPERTY}`);
    return property?.value || null;
  } catch (error) {
    if (error.status === 404) return null;
    throw error;
  }
}

export const saveReport = (issueKey, report) =>
  jira(route`/rest/api/3/issue/${issueKey}/properties/${PROPERTY}`, {
    method: 'PUT',
    body: JSON.stringify(report),
  });

async function taskTypeId(projectKey) {
  const meta = await jira(route`/rest/api/3/issue/createmeta/${projectKey}/issuetypes`);
  // Level 0 is the standard level (task, story, bug). Subtasks are below it, epics above.
  const types = (meta?.issueTypes || meta?.values || []).filter(
    (type) => !type.subtask && (type.hierarchyLevel ?? 0) === 0
  );
  const task = types.find((type) => /^task$/i.test(type.name)) || types[0];
  if (!task) throw new Error('This project has no issue type that can be used for fix tasks.');
  return task.id;
}

const paragraph = (text) => ({ type: 'paragraph', content: [{ type: 'text', text }] });

/** Creates one linked task per failed check. Skips checks that already have an open task. */
export async function createTasks(campaign, report) {
  const failed = report.checks.filter((check) => check.status === 'fail');
  const existing = new Set(campaign.openBlockers.map((item) => item.summary));
  const todo = failed.filter((check) => !existing.has(`${TASK_PREFIX} ${check.title}`));
  const result = { created: [], skipped: failed.length - todo.length, errors: [] };
  if (!todo.length) return result;

  const issueTypeId = await taskTypeId(campaign.projectKey);
  for (const check of todo) {
    const summary = `${TASK_PREFIX} ${check.title}`;
    try {
      const issue = await jira(route`/rest/api/3/issue`, {
        method: 'POST',
        body: JSON.stringify({
          fields: {
            project: { id: campaign.projectId },
            issuetype: { id: issueTypeId },
            summary,
            description: {
              type: 'doc',
              version: 1,
              content: [
                paragraph(`Problem: ${check.detail}`),
                paragraph(`How to fix: ${check.fix}`),
                paragraph(`Page: ${report.url}`),
              ],
            },
          },
        }),
      });
      const item = { key: issue.key, summary, linked: false };
      result.created.push(item);
      // Reads as: the new task blocks the campaign.
      await jira(route`/rest/api/3/issueLink`, {
        method: 'POST',
        body: JSON.stringify({
          type: { name: 'Blocks' },
          inwardIssue: { key: issue.key },
          outwardIssue: { key: campaign.key },
        }),
      });
      item.linked = true;
    } catch (error) {
      result.errors.push(`${check.title}: ${error.message}`);
    }
  }
  return result;
}
