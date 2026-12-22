import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  DynamicTable,
  Heading,
  Inline,
  Label,
  Link,
  LoadingButton,
  Lozenge,
  SectionMessage,
  Spinner,
  Stack,
  Text,
  Textfield,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const VERDICTS = {
  GO: { appearance: 'success', title: 'GO: ready to launch' },
  REVIEW: { appearance: 'warning', title: 'REVIEW: check a few things by hand' },
  'NO-GO': { appearance: 'error', title: 'NO-GO: do not launch yet' },
};

const lozengeFor = ({ status, severity }) => {
  if (status === 'pass') return { appearance: 'success', label: 'Passed' };
  if (status === 'unknown') return { appearance: 'inprogress', label: 'Check by hand' };
  return severity === 'blocker'
    ? { appearance: 'removed', label: 'Critical' }
    : { appearance: 'moved', label: 'Warning' };
};

const rank = ({ status, severity }) =>
  status === 'fail' ? (severity === 'blocker' ? 0 : 1) : status === 'unknown' ? 2 : 3;

const Checks = ({ checks }) => (
  <DynamicTable
    head={{
      cells: [
        { key: 'status', content: 'Result', width: 18 },
        { key: 'check', content: 'Check', width: 27 },
        { key: 'detail', content: 'What we found', width: 55 },
      ],
    }}
    rows={[...checks]
      .sort((a, b) => rank(a) - rank(b))
      .map((check) => {
        const { appearance, label } = lozengeFor(check);
        return {
          key: check.id,
          cells: [
            { key: 'status', content: <Lozenge appearance={appearance}>{label}</Lozenge> },
            { key: 'check', content: <Text>{check.title}</Text> },
            {
              key: 'detail',
              content: (
                <Stack space="space.050">
                  <Text>{check.detail}</Text>
                  {check.status === 'fail' && <Text>Fix: {check.fix}</Text>}
                </Stack>
              ),
            },
          ],
        };
      })}
  />
);

const Report = ({ report }) => {
  const verdict = VERDICTS[report.verdict];
  return (
    <Stack space="space.200">
      <SectionMessage appearance={verdict.appearance} title={verdict.title}>
        <Text>{report.summary}</Text>
        <Text>Last checked: {new Date(report.checkedAt).toLocaleString()}</Text>
      </SectionMessage>

      {report.openBlockers.length > 0 && (
        <Stack space="space.100">
          <Heading size="small">Open blockers in Jira</Heading>
          {report.openBlockers.map((issue) => (
            <Inline key={issue.key} space="space.100" alignBlock="center">
              <Link href={`/browse/${issue.key}`}>{issue.key}</Link>
              <Text>{issue.summary}</Text>
              <Lozenge>{issue.stage || issue.status}</Lozenge>
            </Inline>
          ))}
        </Stack>
      )}

      <Checks checks={report.checks} />
    </Stack>
  );
};

const App = () => {
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(null);
  const [url, setUrl] = useState('');
  const [report, setReport] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  const call = async (name, payload) => {
    setError(null);
    setNotice(null);
    setBusy(name);
    try {
      const result = await invoke(name, payload);
      if (result?.error) {
        setError(result.error);
        return null;
      }
      return result;
    } catch (failure) {
      console.error(failure);
      setError('Launch Guard could not finish. Try again.');
      return null;
    } finally {
      setBusy(null);
    }
  };

  useEffect(() => {
    call('load').then((result) => {
      if (result) {
        setReport(result.report);
        setUrl(result.url);
      }
      setLoading(false);
    });
  }, []);

  const check = async () => {
    const result = await call('check', { url });
    if (result) setReport(result.report);
  };

  const fix = async () => {
    const result = await call('fix');
    if (!result) return;
    setReport(result.report);
    const { created, skipped, errors } = result.tasks;
    const parts = [`Created: ${created.map((task) => task.key).join(', ') || 'none'}.`];
    if (skipped) parts.push(`Already tracked: ${skipped}.`);
    if (errors.length) parts.push(`Problems: ${errors.join('; ')}`);
    setNotice({ appearance: errors.length ? 'warning' : 'success', text: parts.join(' ') });
  };

  if (loading) return <Spinner size="medium" label="Loading Launch Guard" />;

  const failures = report ? report.checks.filter((item) => item.status === 'fail').length : 0;

  return (
    <Stack space="space.200">
      <Stack space="space.050">
        <Label labelFor="landing-url">Landing page URL</Label>
        {/* Not a controlled field: its value travels to Jira and back, which drops letters when typing fast. */}
        <Textfield
          id="landing-url"
          defaultValue={url}
          placeholder="https://example.com/offer?utm_source=google"
          onChange={(event) => setUrl(event.target.value)}
        />
      </Stack>
      <Inline space="space.100">
        <LoadingButton
          appearance="primary"
          isLoading={busy === 'check'}
          isDisabled={!url || Boolean(busy)}
          onClick={check}
        >
          {report ? 'Check again' : 'Check launch'}
        </LoadingButton>
        {failures > 0 && (
          <LoadingButton isLoading={busy === 'fix'} isDisabled={Boolean(busy)} onClick={fix}>
            {`Create fix tasks (${failures})`}
          </LoadingButton>
        )}
      </Inline>

      {error && (
        <SectionMessage appearance="error" title="That did not work">
          <Text>{error}</Text>
        </SectionMessage>
      )}
      {notice && (
        <SectionMessage appearance={notice.appearance} title="Fix tasks">
          <Text>{notice.text}</Text>
        </SectionMessage>
      )}
      {report ? (
        <Report report={report} />
      ) : (
        <Text>Enter the page your ads will lead to. You get a GO or NO-GO with the reasons.</Text>
      )}
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
