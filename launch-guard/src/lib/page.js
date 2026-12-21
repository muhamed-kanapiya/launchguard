import { fetch } from '@forge/api';
import { auditPage, auditCampaignUrl } from './audit';
import { normaliseUrl } from './url';

const PROBE = 'lg_probe';
const TIMEOUT_MS = 12000;
const MAX_CHARS = 2000000;

function withTimeout(promise) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('timeout')), TIMEOUT_MS);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

async function download(url) {
  const target = new URL(url);
  // An extra harmless parameter shows whether redirects keep click IDs and UTM tags.
  target.searchParams.set(PROBE, '1');
  const startedAt = Date.now();
  const response = await fetch(target.toString(), {
    headers: { Accept: 'text/html', 'User-Agent': 'Mozilla/5.0 (compatible; LaunchGuard/1.0)' },
  });
  const html = (await response.text()).slice(0, MAX_CHARS);
  return { status: response.status, finalUrl: response.url || null, html, elapsedMs: Date.now() - startedAt };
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
            error.message === 'timeout'
              ? `The page did not answer within ${TIMEOUT_MS / 1000} seconds.`
              : 'The page could not be opened. Check the address, DNS and SSL certificate.',
          fix: 'Make sure the page is published and opens without a login.',
        },
      ],
    };
  }
}
