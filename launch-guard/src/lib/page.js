import { fetch } from '@forge/api';
import { auditPage, auditCampaignUrl } from './audit';
import { normaliseUrl } from './url';

const PROBE = 'lg_probe';
const TIMEOUT_MS = 12000;
const MAX_CHARS = 2000000;
const MAX_REDIRECTS = 5;

const FAILURES = {
  timeout: `The page did not answer within ${TIMEOUT_MS / 1000} seconds.`,
  'too many redirects': `The page redirects more than ${MAX_REDIRECTS} times.`,
};

function withTimeout(promise) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('timeout')), TIMEOUT_MS);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

async function download(url) {
  const start = new URL(url);
  // An extra harmless parameter shows whether redirects keep click IDs and UTM tags.
  start.searchParams.set(PROBE, '1');
  let current = start.toString();
  const startedAt = Date.now();

  // Redirects are followed by hand: on Forge, response.url is the address of the
  // Atlassian outbound proxy, so it cannot tell us where the visitor ends up.
  for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects += 1) {
    const response = await fetch(current, {
      redirect: 'manual',
      headers: { Accept: 'text/html', 'User-Agent': 'Mozilla/5.0 (compatible; LaunchGuard/1.0)' },
    });
    const location = response.status >= 300 && response.status < 400 && response.headers.get('location');
    if (!location) {
      const html = (await response.text()).slice(0, MAX_CHARS);
      return { status: response.status, finalUrl: current, redirects, html, elapsedMs: Date.now() - startedAt };
    }
    // Every hop goes through the same public-address check as the first URL.
    current = normaliseUrl(new URL(location, current).toString());
  }
  throw new Error('too many redirects');
}

/** Downloads a landing page and returns { url, checks }. */
export async function runPageAudit(input) {
  const url = normaliseUrl(input);
  try {
    const page = await withTimeout(download(url));
    return { url, checks: [...auditPage({ requestedUrl: url, probe: PROBE, ...page }), auditCampaignUrl(url)] };
  } catch (error) {
    console.error('Landing page request failed', error);
    return {
      url,
      checks: [
        {
          id: 'reachable',
          title: 'Page opens',
          severity: 'blocker',
          status: 'fail',
          detail:
            FAILURES[error.message] || 'The page could not be opened. Check the address, DNS and SSL certificate.',
          fix: 'Make sure the page is published and opens without a login.',
        },
      ],
    };
  }
}
