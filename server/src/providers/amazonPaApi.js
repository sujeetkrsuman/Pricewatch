import crypto from 'crypto';

const SERVICE_NAME = 'ProductAdvertisingAPI';
const DEFAULT_HOST = 'webservices.amazon.in';
const DEFAULT_REGION = 'eu-west-1';
const DEFAULT_MARKETPLACE = 'www.amazon.in';

const PAAPI_RESOURCES = [
  'ItemInfo.Title',
  'ItemInfo.ByLineInfo',
  'Images.Primary.Large',
  'Offers.Listings.Price',
  'Offers.Listings.Availability.Type',
  'Offers.Listings.Availability.Message',
];

function sha256Hex(value) {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

function hmacSha256(key, value) {
  return crypto.createHmac('sha256', key).update(value, 'utf8').digest();
}

export function getAmazonPaApiConfig(env = process.env) {
  return {
    accessKey: env.AMAZON_ACCESS_KEY?.trim() || '',
    secretKey: env.AMAZON_SECRET_KEY?.trim() || '',
    partnerTag: env.AMAZON_PARTNER_TAG?.trim() || '',
    host: env.AMAZON_HOST?.trim() || DEFAULT_HOST,
    region: env.AMAZON_REGION?.trim() || DEFAULT_REGION,
    marketplace: env.AMAZON_MARKETPLACE?.trim() || DEFAULT_MARKETPLACE,
  };
}

export function isAmazonPaApiConfigured(env = process.env) {
  const cfg = getAmazonPaApiConfig(env);
  return Boolean(cfg.accessKey && cfg.secretKey && cfg.partnerTag);
}

/**
 * Extract an Amazon ASIN (10 alphanumeric chars) from a product URL.
 */
export function extractAsinFromUrl(productUrl) {
  if (!productUrl || typeof productUrl !== 'string') return null;
  try {
    const parsed = new URL(productUrl);
    const match = parsed.pathname.match(/\/(?:dp|gp\/product|gp\/aw\/d)\/([A-Z0-9]{10})/i);
    return match ? match[1].toUpperCase() : null;
  } catch {
    const fallback = productUrl.match(/\/(?:dp|gp\/product|gp\/aw\/d)\/([A-Z0-9]{10})/i);
    return fallback ? fallback[1].toUpperCase() : null;
  }
}

/**
 * Build AWS Signature Version 4 signed headers for Amazon PA-API 5.0.
 */
export function signPaApiRequest({
  accessKey,
  secretKey,
  host,
  region,
  path,
  target,
  payload,
  timestamp = new Date(),
}) {
  const amzDate = timestamp.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const body = typeof payload === 'string' ? payload : JSON.stringify(payload);
  const payloadHash = sha256Hex(body);

  const headers = {
    'content-encoding': 'amz-1.0',
    'content-type': 'application/json; charset=utf-8',
    host,
    'x-amz-date': amzDate,
    'x-amz-target': target,
  };

  const sortedKeys = Object.keys(headers).sort();
  const canonicalHeaders = sortedKeys.map((k) => `${k}:${headers[k]}\n`).join('');
  const signedHeaders = sortedKeys.join(';');

  const canonicalRequest = [
    'POST',
    path,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/${region}/${SERVICE_NAME}/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = hmacSha256(`AWS4${secretKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, SERVICE_NAME);
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = crypto
    .createHmac('sha256', kSigning)
    .update(stringToSign, 'utf8')
    .digest('hex');

  return {
    ...headers,
    authorization: `AWS4-HMAC-SHA256 Credential=${accessKey}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
}

/**
 * Normalize a single PA-API 5.0 item into PriceWatch's standard product shape.
 */
export function parsePaApiItem(item) {
  if (!item || !item.ASIN) return null;

  const listing = item.Offers?.Listings?.[0] || null;
  const priceObj = listing?.Price || null;
  const amount = typeof priceObj?.Amount === 'number' && Number.isFinite(priceObj.Amount)
    ? priceObj.Amount
    : null;
  const currency = priceObj?.Currency || 'INR';

  const availabilityType = listing?.Availability?.Type || '';
  const inStock = availabilityType
    ? availabilityType.toLowerCase() !== 'outofstock'
    : amount !== null;

  return {
    asin: item.ASIN,
    title: item.ItemInfo?.Title?.DisplayValue || null,
    brand:
      item.ItemInfo?.ByLineInfo?.Brand?.DisplayValue ||
      item.ItemInfo?.ByLineInfo?.Manufacturer?.DisplayValue ||
      null,
    imageUrl: item.Images?.Primary?.Large?.URL || null,
    productUrl: item.DetailPageURL || `https://www.amazon.in/dp/${item.ASIN}`,
    price: amount,
    currency,
    inStock,
    availabilityMessage: listing?.Availability?.Message || null,
  };
}

async function callPaApiOperation(operation, payload, { env = process.env, fetchImpl = fetch } = {}) {
  const cfg = getAmazonPaApiConfig(env);
  if (!cfg.accessKey || !cfg.secretKey || !cfg.partnerTag) {
    return { ok: false, errorType: 'not_configured', message: 'Amazon PA-API 5.0 credentials are not configured.' };
  }

  const operationSlug = operation.toLowerCase();
  const path = `/paapi5/${operationSlug}`;
  const target = `com.amazon.paapi5.v1.ProductAdvertisingAPIv1.${operation}`;
  const body = JSON.stringify({
    ...payload,
    PartnerTag: cfg.partnerTag,
    PartnerType: 'Associates',
    Marketplace: cfg.marketplace,
  });

  const headers = signPaApiRequest({
    accessKey: cfg.accessKey,
    secretKey: cfg.secretKey,
    host: cfg.host,
    region: cfg.region,
    path,
    target,
    payload: body,
  });

  let response;
  try {
    response = await fetchImpl(`https://${cfg.host}${path}`, {
      method: 'POST',
      headers,
      body,
      signal: AbortSignal.timeout(12_000),
    });
  } catch (err) {
    return {
      ok: false,
      errorType: 'network_error',
      message: `Failed to reach Amazon PA-API: ${err.message}`,
    };
  }

  let json;
  try {
    json = await response.json();
  } catch (err) {
    return {
      ok: false,
      errorType: 'parse_error',
      message: `Invalid JSON response from Amazon PA-API: ${err.message}`,
    };
  }

  if (!response.ok || json.Errors?.length) {
    const firstErr = json.Errors?.[0];
    const code = firstErr?.Code || '';
    const message = firstErr?.Message || `Amazon PA-API returned HTTP ${response.status}`;

    if (response.status === 429 || /TooManyRequests/i.test(code)) {
      return { ok: false, errorType: 'rate_limited', message };
    }
    if (/InvalidParameterValue|ItemNotAccessible|NoResults/i.test(code) || response.status === 404) {
      return { ok: false, errorType: 'not_found', message };
    }
    return { ok: false, errorType: 'api_error', code, message };
  }

  return { ok: true, data: json };
}

export async function searchAmazonItems(query, options = {}) {
  const result = await callPaApiOperation(
    'SearchItems',
    {
      Keywords: query,
      SearchIndex: options.searchIndex || 'All',
      ItemCount: Math.min(Math.max(options.itemCount || 10, 1), 10),
      Resources: PAAPI_RESOURCES,
    },
    options
  );

  if (!result.ok) return result;
  const items = (result.data.SearchResult?.Items || [])
    .map(parsePaApiItem)
    .filter(Boolean);

  return { ok: true, items };
}

export async function getAmazonItemByAsin(asin, options = {}) {
  const result = await callPaApiOperation(
    'GetItems',
    {
      ItemIds: [asin],
      Resources: PAAPI_RESOURCES,
    },
    options
  );

  if (!result.ok) return result;
  const item = parsePaApiItem(result.data.ItemsResult?.Items?.[0]);
  if (!item) {
    return { ok: false, errorType: 'not_found', message: `No item returned for ASIN ${asin}.` };
  }

  return { ok: true, item };
}
