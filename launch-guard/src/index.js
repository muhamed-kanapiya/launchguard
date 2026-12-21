import Resolver from '@forge/resolver';
import { decide } from './lib/audit';
import { runPageAudit } from './lib/page';
import { createTasks, readCampaign, readReport, saveReport } from './lib/jira';

const ISSUE_KEY = /^[A-Z][A-Z0-9_]+-\d+$/;

const buildReport = (audit, openBlockers = []) => ({
  ...decide(audit.checks, openBlockers),
  url: audit.url,
  checkedAt: new Date().toISOString(),
  checks: audit.checks,
  openBlockers,
});

async function checkCampaign(issueKey, urlInput) {
  const campaign = await readCampaign(issueKey);
  const previous = urlInput ? null : await readReport(issueKey);
  const url = urlInput || previous?.url || campaign.landingUrl;
  if (!url) throw new Error('No landing page URL found. Add it to the issue description or enter it.');
  const report = buildReport(await runPageAudit(url), campaign.openBlockers);
  await saveReport(issueKey, report).catch((error) => {
    // A viewer without edit rights can still see the result.
    console.warn('The report was not saved', error.message);
  });
  return { campaign, report };
}

async function fixCampaign(issueKey) {
  const saved = await readReport(issueKey);
  const { campaign, report } = saved
    ? { campaign: await readCampaign(issueKey), report: saved }
    : await checkCampaign(issueKey);
  const tasks = await createTasks(campaign, report);
  // The new tasks are blockers now, so the verdict has to include them.
  const refreshed = await readCampaign(issueKey);
  const updated = {
    ...report,
    ...decide(report.checks, refreshed.openBlockers),
    openBlockers: refreshed.openBlockers,
  };
  await saveReport(issueKey, updated).catch((error) => console.warn('The report was not saved', error.message));
  return { tasks, report: updated };
}

// Returns errors as data, so the panel and the agent can show a readable message.
const safely = async (work) => {
  try {
    return await work();
  } catch (error) {
    console.error(error);
    return { error: error.message || 'Something went wrong. Try again.' };
  }
};

/* ---------- Jira issue panel ---------- */

const resolver = new Resolver();
const issueKeyOf = (request) => request.context.extension.issue.key;

resolver.define('load', (request) =>
  safely(async () => {
    const issueKey = issueKeyOf(request);
    const [campaign, report] = await Promise.all([readCampaign(issueKey), readReport(issueKey)]);
    return { report, url: report?.url || campaign.landingUrl || '' };
  })
);

resolver.define('check', (request) =>
  safely(async () => {
    const { report } = await checkCampaign(issueKeyOf(request), request.payload?.url);
    return { report };
  })
);

resolver.define('fix', (request) => safely(() => fixCampaign(issueKeyOf(request))));

export const handler = resolver.getDefinitions();

/* ---------- Rovo agent actions and MCP tools ---------- */

function resolveIssueKey(payload) {
  const candidates = [payload?.issueKey, payload?.context?.jira?.issueKey];
  const key = candidates.map((value) => String(value || '').trim().toUpperCase()).find((value) => ISSUE_KEY.test(value));
  if (!key) throw new Error('Tell me the Jira issue key of the campaign, for example MKT-12.');
  return key;
}

const forAgent = (report) => ({
  verdict: report.verdict,
  summary: report.summary,
  landingPage: report.url,
  openJiraBlockers: report.openBlockers,
  checks: report.checks.map(({ title, severity, status, detail, fix }) => ({
    title,
    severity,
    status,
    detail,
    ...(status === 'pass' ? {} : { fix }),
  })),
});

export const checkLaunch = (payload) =>
  safely(async () => {
    const issueKey = resolveIssueKey(payload);
    const { report } = await checkCampaign(issueKey, payload.landingUrl);
    return { issueKey, ...forAgent(report) };
  });

// Needs no Jira access, so it works for any connected MCP client.
export const auditLandingPage = (payload) =>
  safely(async () => forAgent(buildReport(await runPageAudit(payload?.landingUrl))));

export const createFixTasks = (payload) =>
  safely(async () => {
    const issueKey = resolveIssueKey(payload);
    const { tasks, report } = await fixCampaign(issueKey);
    return { issueKey, verdict: report.verdict, ...tasks };
  });
