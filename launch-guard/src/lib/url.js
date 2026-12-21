const PRIVATE_HOST =
  /^(localhost|.*\.(local|internal|localhost)|0\.|10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[)/i;

/** Returns a normalised public http(s) URL, or throws an error that is safe to show. */
export function normaliseUrl(input) {
  const raw = String(input || '').trim();
  if (!raw) throw new Error('Enter the landing page URL.');
  let url;
  try {
    url = new URL(/^[a-z][a-z\d+.-]*:/i.test(raw) ? raw : `https://${raw}`);
  } catch {
    throw new Error('That does not look like a valid URL.');
  }
  if (!/^https?:$/.test(url.protocol)) throw new Error('Only http and https pages can be checked.');
  if (!url.hostname.includes('.') || PRIVATE_HOST.test(url.hostname)) {
    throw new Error('Only public pages can be checked.');
  }
  url.username = '';
  url.password = '';
  url.hash = '';
  return url.toString();
}

/** Finds the first web link in a Jira description (Atlassian Document Format). */
export function findUrlInAdf(node) {
  if (!node || typeof node !== 'object') return null;
  const link = (node.marks || []).find((mark) => mark.type === 'link');
  const candidate = link?.attrs?.href || (/card$/i.test(node.type || '') ? node.attrs?.url : null);
  if (/^https?:/i.test(candidate || '') && !/\.atlassian\.net\//i.test(candidate)) return candidate;
  const plain = (node.text || '').match(/https?:\/\/[^\s<>"')]+/i);
  if (plain && !/\.atlassian\.net\//i.test(plain[0])) return plain[0].replace(/[.,;:!?]+$/, '');
  for (const child of node.content || []) {
    const found = findUrlInAdf(child);
    if (found) return found;
  }
  return null;
}
