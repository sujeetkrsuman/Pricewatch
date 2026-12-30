const FLIPKART_API_BASE = 'https://affiliate-api.flipkart.net/affiliate/1.0';

export function getFlipkartConfig(env = process.env) {
  return {
    affiliateId: env.FLIPKART_AFFILIATE_ID?.trim() || '',
    affiliateToken: env.FLIPKART_AFFILIATE_TOKEN?.trim() || '',
  };
}

export function isFlipkartApiConfigured(env = process.env) {
  const cfg = getFlipkartConfig(env);
  return Boolean(cfg.affiliateId && cfg.affiliateToken);
}

export function extractFlipkartPidFromUrl(productUrl) {
  if (!productUrl || typeof productUrl !== 'string') return null;
  try {
    const parsed = new URL(productUrl);
    const pid = parsed.searchParams.get('pid');
    if (pid) return pid.trim();
    const itmMatch = parsed.pathname.match(/\/p\/(itm[a-z0-9]+)/i);
    return itmMatch ? itmMatch[1] : null;
  } catch {
    return null;
  }
}

export function parseFlipkartProduct(raw) {
  const info = raw?.productBaseInfoV1;
  if (!info?.productId) return null;

  const priceObj =
    info.flipkartSpecialPrice ||
    info.flipkartSellingPrice ||
    info.maximumRetailPrice ||
    null;

  const amount =
    typeof priceObj?.amount === 'number' && Number.isFinite(priceObj.amount)
      ? priceObj.amount
      : null;

  const imageUrls = info.imageUrls || {};
  const imageUrl =
    imageUrls['400x400'] ||
    imageUrls['800x800'] ||
    imageUrls['200x200'] ||
    Object.values(imageUrls)[0] ||
    null;

  return {
    pid: info.productId,
    title: info.title || null,
    brand: info.productBrand || null,
    imageUrl,
    productUrl: info.productUrl || null,
    price: amount,
    currency: priceObj?.currency || 'INR',
    inStock: info.inStock !== undefined ? Boolean(info.inStock) : amount !== null,
  };
}

async function callFlipkartApi(pathWithQuery, { env = process.env, fetchImpl = fetch } = {}) {
  const cfg = getFlipkartConfig(env);
  if (!cfg.affiliateId || !cfg.affiliateToken) {
    return {
      ok: false,
      errorType: 'not_configured',
      message: 'Flipkart Affiliate API credentials are not configured.',
    };
  }

  let response;
  try {
    response = await fetchImpl(`${FLIPKART_API_BASE}${pathWithQuery}`, {
      method: 'GET',
      headers: {
        'Fk-Affiliate-Id': cfg.affiliateId,
        'Fk-Affiliate-Token': cfg.affiliateToken,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(12_000),
    });
  } catch (err) {
    return {
      ok: false,
      errorType: 'network_error',
      message: `Failed to reach Flipkart Affiliate API: ${err.message}`,
    };
  }

  if (response.status === 429) {
    return { ok: false, errorType: 'rate_limited', message: 'Flipkart API rate limit exceeded.' };
  }
  if (response.status === 404) {
    return { ok: false, errorType: 'not_found', message: 'Product not found on Flipkart API.' };
  }

  let json;
  try {
    json = await response.json();
  } catch (err) {
    return {
      ok: false,
      errorType: 'parse_error',
      message: `Invalid JSON response from Flipkart API: ${err.message}`,
    };
  }

  if (!response.ok) {
    return {
      ok: false,
      errorType: 'api_error',
      message: json?.message || `Flipkart API returned HTTP ${response.status}`,
    };
  }

  return { ok: true, data: json };
}

export async function getFlipkartItemByPid(pid, options = {}) {
  const result = await callFlipkartApi(`/product.json?id=${encodeURIComponent(pid)}`, options);
  if (!result.ok) return result;

  const item = parseFlipkartProduct(result.data);
  if (!item) {
    return { ok: false, errorType: 'not_found', message: `No product returned for Flipkart ID ${pid}.` };
  }

  return { ok: true, item };
}

export async function searchFlipkartItems(query, options = {}) {
  const count = Math.min(Math.max(options.resultCount || 10, 1), 10);
  const result = await callFlipkartApi(
    `/search.json?query=${encodeURIComponent(query)}&resultCount=${count}`,
    options
  );
  if (!result.ok) return result;

  const rawList = result.data?.products || result.data?.productInfoList || [];
  const items = rawList.map(parseFlipkartProduct).filter(Boolean);
  return { ok: true, items };
}
