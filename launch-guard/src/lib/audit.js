// Pure landing page checks. No network and no Forge imports, so they are easy to test.

export const STATUS = { PASS: 'pass', FAIL: 'fail', UNKNOWN: 'unknown' };
export const SEVERITY = { BLOCKER: 'blocker', WARNING: 'warning' };

const PIXELS = [
  ['Google Ads', /\bAW-\d{6,}/],
  ['Meta Pixel', /connect\.facebook\.net|\bfbq\s*\(/],
  ['TikTok Pixel', /analytics\.tiktok\.com|\bttq\.(load|page|track)/],
  ['LinkedIn Insight', /snap\.licdn\.com|_linkedin_partner_id/],
];

const PLACEHOLDERS = [
  [/lorem ipsum/i, 'Lorem ipsum'],
  [/\bTODO\b/, 'TODO'],
  [/\[(your|insert)[^\]]{0,40}\]/i, 'an unfilled [your …] field'],
  [/\{\{\s*[\w.]+\s*\}\}/, 'an unrendered {{template}} tag'],
  [/\b(your headline here|sample text|placeholder text)\b/i, 'placeholder copy'],
];

const clip = (text, max = 120) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

const decode = (text) =>
  text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&amp;/gi, '&');

const toText = (html) => decode(html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

export function parsePage(rawHtml) {
  // Commented-out tags do not run in a browser, so they must not count as installed.
  const html = rawHtml.replace(/<!--[\s\S]*?-->/g, '');
  const body = (html.match(/<body[^>]*>([\s\S]*)/i) || [null, html])[1];
  const visible = body.replace(/<(script|style|noscript|template)\b[\s\S]*?<\/\1>/gi, ' ');
  const text = toText(visible);
  const scripts = (html.match(/<script\b/gi) || []).length;
  return {
    html,
    visible,
    text,
    title: toText((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || ['', ''])[1]),
    h1: toText((visible.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || ['', ''])[1]),
    // Almost no server-side text plus scripts: the content is drawn by JavaScript.
    clientRendered: text.length < 200 && scripts > 0,
  };
}

/**
 * @param {object} page
 * @param {string} page.requestedUrl  URL entered by the user
 * @param {string|null} page.finalUrl URL after redirects, null if not known
 * @param {number} page.status        HTTP status
 * @param {string} page.html          Response body
 * @param {number} page.elapsedMs     Time to download the HTML
 * @param {number} page.redirects     Number of redirects followed
 * @param {string|null} page.probe    Name of the query parameter added to test redirects
 */
export function auditPage({ requestedUrl, finalUrl, status, html, elapsedMs, probe, redirects = 0 }) {
  const checks = [];
  const add = (id, title, severity, state, detail, fix) =>
    checks.push({ id, title, severity, status: state, detail, fix });
  const { PASS, FAIL, UNKNOWN } = STATUS;
  const { BLOCKER, WARNING } = SEVERITY;

  const ok = status >= 200 && status < 300;
  add(
    'reachable',
    'Page opens',
    BLOCKER,
    ok ? PASS : FAIL,
    `Server answered with HTTP ${status}.`,
    'Publish the page or correct the URL. Ads that lead to an error page waste the whole budget.'
  );
  if (!ok) return checks;

  const landedOn = finalUrl || requestedUrl;
  const https = /^https:/i.test(landedOn);
  add(
    'https',
    'Secure connection',
    BLOCKER,
    https ? PASS : FAIL,
    https ? 'The page is served over HTTPS.' : 'The page is served over plain HTTP.',
    'Install an SSL certificate and redirect HTTP to HTTPS.'
  );

  if (probe) {
    let state = UNKNOWN;
    let detail = 'The final address after redirects could not be read.';
    if (finalUrl) {
      const kept = new URL(finalUrl).searchParams;
      const sent = new URL(requestedUrl).searchParams;
      const lost = [probe, ...sent.keys()].filter((name) => !kept.has(name));
      state = lost.length ? FAIL : PASS;
      detail = lost.length
        ? 'A redirect drops URL parameters, so click IDs and UTM tags never reach the page.'
        : redirects
          ? `Click IDs and UTM tags survive ${redirects === 1 ? 'the redirect' : `all ${redirects} redirects`}.`
          : 'The link opens the page directly, with no redirect.';
    }
    add(
      'redirect-params',
      'Ad click tracking survives redirects',
      BLOCKER,
      state,
      detail,
      'Point ads at the final URL, or make the redirect keep the query string.'
    );
  }

  const page = parsePage(html);
  // When JavaScript draws the page, "not found" only means "not visible to us".
  const missing = page.clientRendered ? UNKNOWN : FAIL;
  const jsNote = page.clientRendered ? ' The page is drawn by JavaScript, so check this by hand.' : '';

  const gtm = /googletagmanager\.com\/gtm\.js|\bGTM-[A-Z0-9]{4,}\b/.test(page.html);
  const ga4 = /gtag\/js\?id=G-|['"]G-[A-Z0-9]{6,}['"]/.test(page.html);
  add(
    'analytics',
    'Analytics installed',
    BLOCKER,
    gtm || ga4 ? PASS : missing,
    gtm || ga4
      ? `Found ${[gtm && 'Google Tag Manager', ga4 && 'Google Analytics 4'].filter(Boolean).join(' and ')}.`
      : `No Google Analytics 4 or Tag Manager code found.${jsNote}`,
    'Add GA4 or Google Tag Manager to the page before spending on traffic.'
  );

  const pixels = PIXELS.filter(([, pattern]) => pattern.test(page.html)).map(([name]) => name);
  let pixelState = missing;
  let pixelDetail = `No ad platform pixel found.${jsNote}`;
  if (pixels.length) {
    pixelState = PASS;
    pixelDetail = `Found ${pixels.join(', ')}.`;
  } else if (gtm) {
    pixelState = UNKNOWN;
    pixelDetail = 'Tag Manager may load the pixel. Confirm it in GTM preview mode.';
  }
  add(
    'ad-pixel',
    'Ad pixel installed',
    WARNING,
    pixelState,
    pixelDetail,
    'Install the pixel of the ad platform you buy traffic from, so it can optimise for conversions.'
  );

  const form = /<form\b/i.test(page.visible);
  const contact = /href\s*=\s*["']?(tel:|mailto:|https?:\/\/(wa\.me|api\.whatsapp\.com|t\.me|m\.me)\/)/i.test(page.visible);
  add(
    'lead-capture',
    'Visitors can convert',
    BLOCKER,
    form || contact ? PASS : missing,
    form || contact
      ? `Found ${[form && 'a form', contact && 'a contact link'].filter(Boolean).join(' and ')}.`
      : `No form, phone, email or messenger link found.${jsNote}`,
    'Add a form or a contact link so visitors can become leads.'
  );

  const mobile = /<meta[^>]+name\s*=\s*["']?viewport/i.test(page.html);
  add(
    'mobile',
    'Mobile layout enabled',
    BLOCKER,
    mobile ? PASS : FAIL,
    mobile ? 'The viewport meta tag is set.' : 'The viewport meta tag is missing, so phones show a tiny desktop page.',
    'Add <meta name="viewport" content="width=device-width, initial-scale=1"> to the head.'
  );

  const placeholder = PLACEHOLDERS.find(([pattern]) => pattern.test(page.text));
  add(
    'placeholder',
    'No placeholder text',
    BLOCKER,
    placeholder ? FAIL : page.clientRendered ? UNKNOWN : PASS,
    placeholder ? `Found ${placeholder[1]} on the page.` : `No placeholder text found.${jsNote}`,
    'Replace the placeholder with final copy.'
  );

  add(
    'headline',
    'Clear headline',
    WARNING,
    page.h1 ? PASS : missing,
    page.h1 ? `H1: "${clip(page.h1)}"` : `No H1 headline found.${jsNote}`,
    'Add one H1 that repeats the promise made in the ad.'
  );

  const privacy = /privacy|конфиденциальност|персональн\S+ данн|құпиялылық/i.test(page.visible);
  add(
    'privacy',
    'Privacy policy linked',
    WARNING,
    privacy ? PASS : missing,
    privacy ? 'The page mentions a privacy policy.' : `No privacy policy link found.${jsNote}`,
    'Link a privacy policy near the form. Ad platforms expect one when you collect personal data.'
  );

  const seconds = (elapsedMs / 1000).toFixed(1);
  add(
    'speed',
    'Server responds quickly',
    WARNING,
    elapsedMs <= 3000 ? PASS : FAIL,
    `The HTML took ${seconds} s to download.`,
    'Speed up the server or add a CDN. The target for the HTML is under 3 seconds.'
  );

  return checks;
}

export function auditCampaignUrl(url) {
  const params = new URL(url).searchParams;
  const missing = ['utm_source', 'utm_medium', 'utm_campaign'].filter((name) => !params.get(name));
  return {
    id: 'utm',
    title: 'UTM tags on the campaign link',
    severity: SEVERITY.WARNING,
    status: missing.length ? STATUS.FAIL : STATUS.PASS,
    detail: missing.length ? `Missing: ${missing.join(', ')}.` : 'utm_source, utm_medium and utm_campaign are set.',
    fix: 'Use a link with utm_source, utm_medium and utm_campaign, so results can be attributed.',
  };
}

/** Turns checks and open Jira blockers into one verdict. */
export function decide(checks, openBlockers = []) {
  const { FAIL, UNKNOWN } = STATUS;
  const isBlocker = (check) => check.severity === SEVERITY.BLOCKER;
  const blockers = checks.filter((c) => isBlocker(c) && c.status === FAIL);
  const warnings = checks.filter((c) => !isBlocker(c) && c.status === FAIL);
  const unknown = checks.filter((c) => c.status === UNKNOWN);

  let verdict = 'GO';
  if (blockers.length || openBlockers.length) verdict = 'NO-GO';
  else if (unknown.some(isBlocker)) verdict = 'REVIEW';

  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const parts = [];
  if (blockers.length) parts.push(plural(blockers.length, 'critical problem'));
  if (openBlockers.length) parts.push(plural(openBlockers.length, 'open blocker') + ' in Jira');
  if (warnings.length) parts.push(plural(warnings.length, 'warning'));
  if (unknown.length) parts.push(`${plural(unknown.length, 'item')} to check by hand`);

  return { verdict, summary: parts.length ? `${parts.join(', ')}.` : 'Every check passed.' };
}
