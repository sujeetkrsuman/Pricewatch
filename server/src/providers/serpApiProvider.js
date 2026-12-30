const SERPAPI_ENDPOINT = 'https://serpapi.com/search.json';

export function isSerpApiConfigured(env = process.env) {
  return Boolean(env.SERPAPI_KEY?.trim());
}

export function parseInrPrice(rawPrice, extractedPrice) {
  if (typeof extractedPrice === 'number' && Number.isFinite(extractedPrice) && extractedPrice >= 0) {
    return extractedPrice;
  }
  if (typeof rawPrice === 'string') {
    const cleaned = rawPrice.replace(/[^0-9.]/g, '');
    const num = Number(cleaned);
    if (Number.isFinite(num) && num >= 0) return num;
  }
  return null;
}

const STORE_SOURCE_KEYWORDS = {
  amazon_in: ['amazon'],
  flipkart: ['flipkart'],
  myntra: ['myntra'],
  ajio: ['ajio'],
  croma: ['croma'],
  reliancedigital: ['reliance digital', 'reliancedigital'],
  meesho: ['meesho'],
  nykaa: ['nykaa'],
  tatacliq: ['tata cliq', 'tatacliq'],
  snapdeal: ['snapdeal'],
};

function matchesStore(sourceText = '', store = '', storeDomain = '') {
  const hay = sourceText.toLowerCase();
  if (store && STORE_SOURCE_KEYWORDS[store]) {
    if (STORE_SOURCE_KEYWORDS[store].some((kw) => hay.includes(kw))) return true;
  }
  if (storeDomain) {
    const domainRoot = storeDomain.split('.')[0].toLowerCase();
    if (domainRoot && hay.includes(domainRoot)) return true;
  }
  return false;
}

export function parseSerpApiShoppingResults(results = [], { store = '', storeDomain = '' } = {}) {
  return results
    .map((entry) => {
      const price = parseInrPrice(entry.price, entry.extracted_price);
      return {
        title: entry.title || null,
        brand: entry.source || null,
        source: entry.source || '',
        imageUrl: entry.thumbnail || null,
        productUrl: entry.product_link || entry.link || null,
        price,
        currency: 'INR',
        inStock: price !== null,
      };
    })
    .filter((item) => item.title)
    .sort((a, b) => {
      const aMatch = matchesStore(a.source, store, storeDomain) ? 0 : 1;
      const bMatch = matchesStore(b.source, store, storeDomain) ? 0 : 1;
      return aMatch - bMatch;
    });
}

export async function searchSerpApiShopping(query, { env = process.env, fetchImpl = fetch, store = '', storeDomain = '' } = {}) {
  const apiKey = env.SERPAPI_KEY?.trim();
  if (!apiKey) {
    return {
      ok: false,
      errorType: 'not_configured',
      message: 'SERPAPI_KEY is not configured.',
    };
  }

  const url = new URL(SERPAPI_ENDPOINT);
  url.searchParams.set('engine', 'google_shopping');
  url.searchParams.set('q', query);
  url.searchParams.set('gl', 'in');
  url.searchParams.set('hl', 'en');
  url.searchParams.set('api_key', apiKey);

  let response;
  try {
    response = await fetchImpl(url.toString(), {
      method: 'GET',
      signal: AbortSignal.timeout(12_000),
    });
  } catch (err) {
    return { ok: false, errorType: 'network_error', message: `SerpApi request failed: ${err.message}` };
  }

  let json;
  try {
    json = await response.json();
  } catch (err) {
    return { ok: false, errorType: 'parse_error', message: `Invalid SerpApi JSON: ${err.message}` };
  }

  if (!response.ok || json.error) {
    const message = json.error || `SerpApi HTTP ${response.status}`;
    if (response.status === 429) return { ok: false, errorType: 'rate_limited', message };
    return { ok: false, errorType: 'api_error', message };
  }

  const items = parseSerpApiShoppingResults(json.shopping_results || [], { store, storeDomain });
  if (items.length === 0) {
    return { ok: false, errorType: 'not_found', message: 'No matching shopping results returned by SerpApi.' };
  }

  return { ok: true, items };
}
