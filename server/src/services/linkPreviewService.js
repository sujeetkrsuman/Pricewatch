const BLOCK_INDICATORS = [
  /robot check/i,
  /automated access/i,
  /captcha/i,
  /cf-challenge/i,
  /are you a human/i,
];

function decodeHtmlEntities(str = '') {
  return String(str)
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .trim();
}

function getMetaContent(html, attrName, attrValue) {
  const escaped = attrValue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const patterns = [
    new RegExp(`<meta[^>]+${attrName}=["']${escaped}["'][^>]+content=["']([^"']+)["']`, 'i'),
    new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+${attrName}=["']${escaped}["']`, 'i'),
  ];
  for (const re of patterns) {
    const m = html.match(re);
    if (m?.[1]) return decodeHtmlEntities(m[1]);
  }
  return null;
}

function extractJsonLdProducts(html) {
  const scripts = [...html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  const candidates = [];

  for (const match of scripts) {
    try {
      const parsed = JSON.parse(match[1].trim());
      const queue = Array.isArray(parsed) ? [...parsed] : [parsed];
      while (queue.length > 0) {
        const node = queue.shift();
        if (!node || typeof node !== 'object') continue;
        if (Array.isArray(node['@graph'])) {
          queue.push(...node['@graph']);
        }
        const type = Array.isArray(node['@type']) ? node['@type'].join(',') : String(node['@type'] || '');
        if (/product/i.test(type)) {
          candidates.push(node);
        }
      }
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  }
  return candidates;
}

function parseOfferPrice(offers) {
  if (!offers) return { price: null, currency: 'INR', inStock: undefined };
  const offer = Array.isArray(offers) ? offers[0] : offers;
  if (!offer || typeof offer !== 'object') return { price: null, currency: 'INR', inStock: undefined };

  const rawPrice = offer.price ?? offer.lowPrice ?? offer.highPrice;
  const num = typeof rawPrice === 'number' ? rawPrice : Number(String(rawPrice ?? '').replace(/[^0-9.]/g, ''));
  const price = Number.isFinite(num) && num > 0 ? num : null;
  const currency = offer.priceCurrency || 'INR';
  const avail = String(offer.availability || '');
  const inStock = avail ? !/outofstock/i.test(avail) : undefined;

  return { price, currency, inStock };
}

function cleanStoreTitle(rawTitle = '') {
  return decodeHtmlEntities(rawTitle)
    .replace(/\s*[-|:]\s*(Buy\s+Online.*|Flipkart\.com|Amazon\.in.*)$/i, '')
    .replace(/^Buy\s+/i, '')
    .trim();
}

export function extractLinkPreviewFromHtml(html, pageUrl = '') {
  if (!html || typeof html !== 'string') return null;

  // Respect anti-bot / CAPTCHA gates and stop immediately if encountered
  const headSlice = html.slice(0, 12000);
  if (BLOCK_INDICATORS.some((re) => re.test(headSlice)) && !headSlice.includes('og:image')) {
    return { blocked: true };
  }

  const ldProducts = extractJsonLdProducts(html);
  const ld = ldProducts[0] || null;

  const ogTitle =
    getMetaContent(html, 'property', 'og:title') ||
    getMetaContent(html, 'name', 'twitter:title');
  const htmlTitle = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];

  const ldImageRaw = Array.isArray(ld?.image) ? ld.image[0] : ld?.image;
  const ldImage = typeof ldImageRaw === 'string' ? ldImageRaw : ldImageRaw?.url || null;

  let amazonLandingImage = null;
  const landingTag = html.match(/<img[^>]+id=["']landingImage["'][^>]*>/i)?.[0];
  if (landingTag) {
    const oldHires = landingTag.match(/data-old-hires=["']([^"']+)["']/i)?.[1];
    const dynImg = landingTag.match(/data-a-dynamic-image=["']([^"']+)["']/i)?.[1];
    if (oldHires) {
      amazonLandingImage = decodeHtmlEntities(oldHires);
    } else if (dynImg) {
      const firstUrl = decodeHtmlEntities(dynImg).match(/https?:\/\/[^"'\s}]+/i)?.[0];
      if (firstUrl) amazonLandingImage = firstUrl;
    }
  }

  let imageUrl =
    ldImage ||
    getMetaContent(html, 'property', 'og:image') ||
    getMetaContent(html, 'property', 'og:image:secure_url') ||
    getMetaContent(html, 'name', 'twitter:image') ||
    amazonLandingImage ||
    null;

  if (imageUrl && pageUrl) {
    try {
      imageUrl = new URL(imageUrl, pageUrl).toString();
    } catch {
      // Keep original string if URL resolution fails
    }
  }

  const ldBrand = typeof ld?.brand === 'string' ? ld.brand : ld?.brand?.name || null;
  const offerInfo = parseOfferPrice(ld?.offers);

  const metaPriceRaw =
    getMetaContent(html, 'property', 'product:price:amount') ||
    getMetaContent(html, 'property', 'og:price:amount');
  const metaPriceNum = metaPriceRaw ? Number(metaPriceRaw.replace(/[^0-9.]/g, '')) : NaN;
  const price = offerInfo.price ?? (Number.isFinite(metaPriceNum) && metaPriceNum > 0 ? metaPriceNum : null);

  const title = cleanStoreTitle(ld?.name || ogTitle || htmlTitle || '');

  if (!title && !imageUrl && price === null) {
    return null;
  }

  return {
    blocked: false,
    title: title || null,
    brand: ldBrand ? decodeHtmlEntities(ldBrand) : null,
    imageUrl,
    price,
    currency: offerInfo.currency || getMetaContent(html, 'property', 'product:price:currency') || 'INR',
    inStock: offerInfo.inStock,
  };
}

/**
 * Fetch standard OpenGraph / JSON-LD link preview metadata for a product URL.
 * Never bypasses CAPTCHAs or anti-bot protections; returns null on block/failure.
 */
export async function fetchPublicLinkPreview(url, { fetchImpl = fetch } = {}) {
  if (!url || typeof url !== 'string') return null;

  try {
    const response = await fetchImpl(url, {
      method: 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; PriceWatchLinkPreview/1.0)',
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'en-IN,en;q=0.9',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(6000),
    });

    if (!response.ok) return null;
    const contentType = response.headers?.get?.('content-type') || '';
    if (contentType && !contentType.includes('text/html') && !contentType.includes('application/xhtml')) {
      return null;
    }

    const html = await response.text();
    const preview = extractLinkPreviewFromHtml(html, response.url || url);
    if (!preview || preview.blocked) return null;

    return preview;
  } catch {
    return null;
  }
}
