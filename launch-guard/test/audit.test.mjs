import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { auditPage, auditCampaignUrl, decide } from '../src/lib/audit.js';
import { findUrlInAdf, normaliseUrl } from '../src/lib/url.js';

const read = (name) => readFileSync(new URL(`../../docs/${name}`, import.meta.url), 'utf8');
const run = (html, extra = {}) =>
  auditPage({
    requestedUrl: 'https://shop.test/offer',
    finalUrl: 'https://shop.test/offer?lg_probe=1',
    status: 200,
    elapsedMs: 400,
    probe: 'lg_probe',
    html,
    ...extra,
  });
const statusOf = (checks) => Object.fromEntries(checks.map((check) => [check.id, check.status]));

test('good demo page gets GO', () => {
  const checks = [...run(read('good.html')), auditCampaignUrl('https://a.test/?utm_source=g&utm_medium=cpc&utm_campaign=x')];
  assert.deepEqual(checks.filter((check) => check.status !== 'pass'), []);
  assert.equal(decide(checks).verdict, 'GO');
});

test('bad demo page gets NO-GO, and commented-out analytics does not count', () => {
  const checks = run(read('bad.html'));
  const status = statusOf(checks);
  for (const id of ['analytics', 'ad-pixel', 'lead-capture', 'mobile', 'placeholder', 'headline', 'privacy']) {
    assert.equal(status[id], 'fail', id);
  }
  assert.equal(decide(checks).verdict, 'NO-GO');
});

test('JavaScript-rendered pages are unknown, not failed', () => {
  const checks = run('<html><head><meta name="viewport" content="x"></head><body><div id="root"></div><script src="/app.js"></script></body></html>');
  assert.equal(statusOf(checks)['lead-capture'], 'unknown');
  assert.equal(decide(checks).verdict, 'REVIEW');
});

test('redirects that drop parameters are a blocker', () => {
  assert.equal(statusOf(run(read('good.html'), { finalUrl: 'https://www.shop.test/' }))['redirect-params'], 'fail');
  assert.equal(statusOf(run(read('good.html'), { finalUrl: null }))['redirect-params'], 'unknown');
});

test('an error page stops the audit', () => {
  const checks = run('', { status: 404 });
  assert.equal(checks.length, 1);
  assert.equal(decide(checks).verdict, 'NO-GO');
});

test('an open Jira blocker means NO-GO even when the page is fine', () => {
  assert.equal(decide(run(read('good.html')), [{ key: 'MKT-2' }]).verdict, 'NO-GO');
});

test('URLs are normalised and private hosts rejected', () => {
  assert.equal(normaliseUrl('example.com/a#b'), 'https://example.com/a');
  for (const bad of ['', 'http://localhost', 'http://10.0.0.1', 'http://169.254.169.254/x', 'http://[::1]/', 'javascript:alert(1)', 'file:///etc/passwd']) {
    assert.throws(() => normaliseUrl(bad), Error, bad);
  }
});

test('finds the link in an issue description', () => {
  const doc = (node) => ({ type: 'doc', content: [{ type: 'paragraph', content: [node] }] });
  assert.equal(findUrlInAdf(doc({ type: 'text', text: 'Page: https://a.test/x.' })), 'https://a.test/x');
  assert.equal(findUrlInAdf(doc({ type: 'inlineCard', attrs: { url: 'https://b.test/' } })), 'https://b.test/');
  assert.equal(findUrlInAdf(doc({ type: 'text', text: 'here', marks: [{ type: 'link', attrs: { href: 'https://c.test/' } }] })), 'https://c.test/');
  assert.equal(findUrlInAdf(null), null);
});
