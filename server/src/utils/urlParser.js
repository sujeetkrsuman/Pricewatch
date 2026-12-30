/**
 * E-commerce URL parser & normalizer.
 * Detects store, extracts external product IDs (e.g. Amazon ASIN, Flipkart PID),
 * normalizes tracking params, and infers a readable product title from the URL slug.
 */

const STORE_PATTERNS = [
  { store: 'amazon_in', match: (h) => h.includes('amazon.in') || h.includes('amzn.in') || h.includes('amzn.to') },
  { store: 'flipkart', match: (h) => h.includes('flipkart.com') || h.includes('fkrt.it') },
  { store: 'myntra', match: (h) => h.includes('myntra.com') },
  { store: 'ajio', match: (h) => h.includes('ajio.com') },
  { store: 'croma', match: (h) => h.includes('croma.com') },
  { store: 'reliancedigital', match: (h) => h.includes('reliancedigital.in') },
  { store: 'meesho', match: (h) => h.includes('meesho.com') },
  { store: 'nykaa', match: (h) => h.includes('nykaa.com') },
  { store: 'tatacliq', match: (h) => h.includes('tatacliq.com') },
  { store: 'snapdeal', match: (h) => h.includes('snapdeal.com') },
];

const SLUG_STOPWORDS = new Set([
  'dp', 'gp', 'product', 'p', 'buy', 's', 'itm', 'ip', 'pr', 'shop', 'pd', 'detail',
]);

function toTitleCase(slug) {
  return slug
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)
    .map((word) => (word.length <= 3 && word === word.toUpperCase() ? word : word.charAt(0).toUpperCase() + word.slice(1)))
    .join(' ');
}

/**
 * Parse and normalize an e-commerce product URL.
 * @param {string} rawUrl
 * @returns {{ valid: boolean, error?: string, store?: string, storeDomain?: string, externalProductId?: string|null, normalizedUrl?: string, inferredName?: string }}
 */
export function parseEcommerceUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') {
    return { valid: false, error: 'Product URL is required.' };
  }

  let parsed;
  try {
    const trimmed = rawUrl.trim();
    parsed = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
  } catch {
    return { valid: false, error: 'Please enter a valid product URL (e.g. https://www.amazon.in/...).' };
  }

  if (!['http:', 'https:'].includes(parsed.protocol) || !parsed.hostname.includes('.')) {
    return { valid: false, error: 'URL must use http or https with a valid domain.' };
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  const matched = STORE_PATTERNS.find((entry) => entry.match(host));
  const store = matched ? matched.store : 'other';

  let externalProductId = null;
  const pathname = parsed.pathname;

  if (store === 'amazon_in' || host.includes('amazon.')) {
    const asinMatch = pathname.match(/\/(?:dp|gp\/product|gp\/aw\/d)\/([A-Z0-9]{10})/i);
    if (asinMatch) externalProductId = asinMatch[1].toUpperCase();
  } else if (store === 'flipkart') {
    const pid = parsed.searchParams.get('pid');
    const itmMatch = pathname.match(/\/p\/(itm[a-z0-9]+)/i);
    externalProductId = pid || (itmMatch ? itmMatch[1] : null);
  } else {
    const segments = pathname.split('/').filter(Boolean);
    const last = segments[segments.length - 1];
    const secondLast = segments[segments.length - 2];
    if (last && /^[a-z0-9]{5,24}$/i.test(last) && last !== 'buy') {
      externalProductId = last;
    } else if (secondLast && /^[a-z0-9]{4,24}$/i.test(secondLast)) {
      externalProductId = secondLast;
    }
  }

  // Normalize URL: strip noisy tracking params while preserving essential product params (like Flipkart pid)
  const cleanUrl = new URL(parsed.origin + parsed.pathname.replace(/\/+$/, ''));
  if (store === 'flipkart' && parsed.searchParams.get('pid')) {
    cleanUrl.searchParams.set('pid', parsed.searchParams.get('pid'));
  }

  // Infer readable product name from URL slug
  const segments = pathname.split('/').filter(Boolean);
  const candidateSlug = segments.find((seg) => {
    const lower = seg.toLowerCase();
    if (SLUG_STOPWORDS.has(lower)) return false;
    if (externalProductId && seg.toUpperCase() === externalProductId.toUpperCase()) return false;
    if (/^itm[a-z0-9]+$/i.test(seg)) return false;
    if (/^[0-9]+$/.test(seg)) return false;
    return seg.includes('-') && seg.length >= 4;
  });

  const inferredName = candidateSlug
    ? toTitleCase(decodeURIComponent(candidateSlug)).slice(0, 140)
    : `${store === 'other' ? host : store.replace('_in', '').replace(/^\w/, (c) => c.toUpperCase())} Product${externalProductId ? ` (${externalProductId})` : ''}`;

  return {
    valid: true,
    store,
    storeDomain: host,
    externalProductId,
    normalizedUrl: cleanUrl.toString(),
    inferredName,
  };
}

const SHORT_LINK_HOSTS = ['amzn.in', 'amzn.to', 'fkrt.it', 'dl.flipkart.com'];

/**
 * Safely resolve HTTP redirect Location headers for known short share links
 * (without downloading or scraping page HTML). Falls back to original URL on any error.
 */
export async function resolveShortProductUrl(rawUrl, { fetchImpl = fetch, maxHops = 3 } = {}) {
  if (!rawUrl || typeof rawUrl !== 'string') return rawUrl;

  let current = /^https?:\/\//i.test(rawUrl.trim()) ? rawUrl.trim() : `https://${rawUrl.trim()}`;
  try {
    const initialHost = new URL(current).hostname.toLowerCase().replace(/^www\./, '');
    if (!SHORT_LINK_HOSTS.some((h) => initialHost === h || initialHost.endsWith(`.${h}`))) {
      return current;
    }

    for (let i = 0; i < maxHops; i++) {
      const res = await fetchImpl(current, {
        method: 'HEAD',
        redirect: 'manual',
        signal: AbortSignal.timeout(4000),
      });
      const location = res.headers?.get?.('location');
      if (!location || res.status < 300 || res.status >= 400) break;
      current = new URL(location, current).toString();
    }
  } catch {
    return rawUrl;
  }

  return current;
}
