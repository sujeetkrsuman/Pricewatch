/**
 * Real Integrations Unit Tests
 * Covers Amazon PA-API 5.0 (SigV4 signing, ASIN extraction, item parsing, HTTP mapping),
 * SMTP Email Notification service, and Scheduler cron expression builder.
 */

import cron from '../server/node_modules/node-cron/src/node-cron.js';
import {
  isAmazonPaApiConfigured,
  extractAsinFromUrl,
  signPaApiRequest,
  parsePaApiItem,
  searchAmazonItems,
  getAmazonItemByAsin,
} from '../server/src/providers/amazonPaApi.js';
import {
  getEmailStatus,
  buildPriceAlertEmail,
  sendPriceAlertEmail,
} from '../server/src/services/emailService.js';
import { buildCronExpression } from '../server/src/services/schedulerService.js';
import {
  isFlipkartApiConfigured,
  extractFlipkartPidFromUrl,
  parseFlipkartProduct,
  getFlipkartItemByPid,
} from '../server/src/providers/flipkartApi.js';
import {
  isSerpApiConfigured,
  parseSerpApiShoppingResults,
  searchSerpApiShopping,
} from '../server/src/providers/serpApiProvider.js';
import { resolveShortProductUrl } from '../server/src/utils/urlParser.js';
import { extractLinkPreviewFromHtml } from '../server/src/services/linkPreviewService.js';
import { getCatalogSuggestions, buildStoreSearchLinks } from '../server/src/utils/searchSuggestions.js';

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    console.log(`  ✅ ${name}`);
    passed++;
  } catch (err) {
    console.log(`  ❌ ${name}: ${err.message}`);
    failed++;
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg || 'Assertion failed');
}

function expect(actual) {
  return {
    toBe(expected) {
      if (actual !== expected) {
        throw new Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
      }
    },
    toContain(sub) {
      if (typeof actual !== 'string' || !actual.includes(sub)) {
        throw new Error(`Expected ${JSON.stringify(actual)} to contain ${JSON.stringify(sub)}`);
      }
    },
  };
}

console.log('\nTest Suite: Amazon PA-API 5.0 Client');
console.log('────────────────────────────────────');

await test('isAmazonPaApiConfigured validates required env vars', () => {
  expect(isAmazonPaApiConfigured({})).toBe(false);
  expect(isAmazonPaApiConfigured({ AMAZON_ACCESS_KEY: 'k', AMAZON_SECRET_KEY: 's' })).toBe(false);
  expect(
    isAmazonPaApiConfigured({
      AMAZON_ACCESS_KEY: 'AKIAIOSFODNN7EXAMPLE',
      AMAZON_SECRET_KEY: 'secret',
      AMAZON_PARTNER_TAG: 'tag-21',
    })
  ).toBe(true);
});

await test('extractAsinFromUrl handles Amazon URL formats', () => {
  expect(extractAsinFromUrl('https://www.amazon.in/dp/B0CWLW9MBD')).toBe('B0CWLW9MBD');
  expect(extractAsinFromUrl('https://www.amazon.in/gp/product/b09g9fpgt4?ref=1')).toBe('B09G9FPGT4');
  expect(extractAsinFromUrl('https://www.amazon.in/gp/aw/d/B0CHX1W1XY')).toBe('B0CHX1W1XY');
  expect(extractAsinFromUrl('https://www.flipkart.com/item/p/itm123')).toBe(null);
});

await test('signPaApiRequest generates deterministic AWS4-HMAC-SHA256 signature', () => {
  const timestamp = new Date('2026-10-27T10:00:00.000Z');
  const h1 = signPaApiRequest({
    accessKey: 'AKIAEXAMPLE',
    secretKey: 'SECRETEXAMPLE',
    host: 'webservices.amazon.in',
    region: 'eu-west-1',
    path: '/paapi5/getitems',
    target: 'com.amazon.paapi5.v1.ProductAdvertisingAPIv1.GetItems',
    payload: { ItemIds: ['B0CWLW9MBD'] },
    timestamp,
  });
  const h2 = signPaApiRequest({
    accessKey: 'AKIAEXAMPLE',
    secretKey: 'SECRETEXAMPLE',
    host: 'webservices.amazon.in',
    region: 'eu-west-1',
    path: '/paapi5/getitems',
    target: 'com.amazon.paapi5.v1.ProductAdvertisingAPIv1.GetItems',
    payload: { ItemIds: ['B0CWLW9MBD'] },
    timestamp,
  });

  expect(h1['x-amz-date']).toBe('20261027T100000Z');
  expect(h1['content-encoding']).toBe('amz-1.0');
  expect(h1.authorization).toContain('AWS4-HMAC-SHA256 Credential=AKIAEXAMPLE/20261027/eu-west-1/ProductAdvertisingAPI/aws4_request');
  expect(h1.authorization).toContain('SignedHeaders=content-encoding;content-type;host;x-amz-date;x-amz-target');
  expect(h1.authorization).toBe(h2.authorization);
});

await test('parsePaApiItem extracts price, metadata, and stock status', () => {
  const item = parsePaApiItem({
    ASIN: 'B0CWLW9MBD',
    DetailPageURL: 'https://www.amazon.in/dp/B0CWLW9MBD?tag=tag-21',
    ItemInfo: {
      Title: { DisplayValue: 'Samsung Galaxy S24' },
      ByLineInfo: { Brand: { DisplayValue: 'Samsung' } },
    },
    Images: { Primary: { Large: { URL: 'https://m.media-amazon.com/images/I/test.jpg' } } },
    Offers: {
      Listings: [
        {
          Price: { Amount: 74999, Currency: 'INR' },
          Availability: { Type: 'Now', Message: 'In Stock' },
        },
      ],
    },
  });

  expect(item.asin).toBe('B0CWLW9MBD');
  expect(item.title).toBe('Samsung Galaxy S24');
  expect(item.brand).toBe('Samsung');
  expect(item.price).toBe(74999);
  expect(item.currency).toBe('INR');
  expect(item.inStock).toBe(true);
});

await test('getAmazonItemByAsin & searchAmazonItems handle mocked PA-API responses', async () => {
  const env = {
    AMAZON_ACCESS_KEY: 'AKIAEXAMPLE',
    AMAZON_SECRET_KEY: 'SECRETEXAMPLE',
    AMAZON_PARTNER_TAG: 'tag-21',
  };

  const mockGetFetch = async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      ItemsResult: {
        Items: [
          {
            ASIN: 'B0CWLW9MBD',
            ItemInfo: { Title: { DisplayValue: 'Galaxy S24' } },
            Offers: { Listings: [{ Price: { Amount: 69999, Currency: 'INR' }, Availability: { Type: 'Now' } }] },
          },
        ],
      },
    }),
  });

  const getRes = await getAmazonItemByAsin('B0CWLW9MBD', { env, fetchImpl: mockGetFetch });
  expect(getRes.ok).toBe(true);
  expect(getRes.item.price).toBe(69999);

  const mockRateLimitFetch = async () => ({
    ok: false,
    status: 429,
    json: async () => ({ Errors: [{ Code: 'TooManyRequests', Message: 'Rate exceeded' }] }),
  });

  const searchRes = await searchAmazonItems('phone', { env, fetchImpl: mockRateLimitFetch });
  expect(searchRes.ok).toBe(false);
  expect(searchRes.errorType).toBe('rate_limited');
});

console.log('\nTest Suite: Email Service & Scheduler');
console.log('─────────────────────────────────────');

await test('getEmailStatus reports disabled, missing config, and ready states', () => {
  const s1 = getEmailStatus({ EMAIL_ENABLED: 'false' });
  expect(s1.ready).toBe(false);

  const s2 = getEmailStatus({ EMAIL_ENABLED: 'true', EMAIL_HOST: 'smtp.gmail.com' });
  expect(s2.configured).toBe(false);
  expect(s2.ready).toBe(false);

  const s3 = getEmailStatus({
    EMAIL_ENABLED: 'true',
    EMAIL_HOST: 'smtp.gmail.com',
    EMAIL_USER: 'u@example.com',
    EMAIL_PASS: 'app-pass',
  });
  expect(s3.configured).toBe(true);
  expect(s3.ready).toBe(true);
});

await test('buildPriceAlertEmail escapes HTML and formats INR prices', () => {
  const built = buildPriceAlertEmail({
    userName: 'Asha',
    productName: 'Sony <XM5>',
    currentPrice: 24990,
    targetPrice: 25000,
    productUrl: 'https://www.amazon.in/dp/B09XS7JWHH',
    storeName: 'Amazon India',
  });

  expect(built.subject).toContain('Sony <XM5>');
  expect(built.html).toContain('Sony &lt;XM5&gt;');
  expect(built.html).toContain('24,990');
  expect(built.text).toContain('25,000');
});

await test('sendPriceAlertEmail sends when enabled and skips safely when disabled', async () => {
  const disabledRes = await sendPriceAlertEmail(
    { to: 'user@example.com', productName: 'Item', currentPrice: 100, targetPrice: 120 },
    { env: { EMAIL_ENABLED: 'false' } }
  );
  expect(disabledRes.sent).toBe(false);
  expect(disabledRes.reason).toBe('email_disabled');

  let capturedMail = null;
  const mockTransporter = {
    async sendMail(mail) {
      capturedMail = mail;
      return { messageId: '<msg-1@pricewatch.app>' };
    },
  };

  const sentRes = await sendPriceAlertEmail(
    { to: 'user@example.com', productName: 'Item', currentPrice: 100, targetPrice: 120 },
    {
      env: {
        EMAIL_ENABLED: 'true',
        EMAIL_HOST: 'smtp.gmail.com',
        EMAIL_USER: 'alerts@example.com',
        EMAIL_PASS: 'secret',
      },
      transporter: mockTransporter,
    }
  );
  expect(sentRes.sent).toBe(true);
  expect(sentRes.messageId).toBe('<msg-1@pricewatch.app>');
  assert(capturedMail && capturedMail.to === 'user@example.com', 'Transporter should receive mail');
});

await test('buildCronExpression produces valid cron expressions including 60+ min', () => {
  const c15 = buildCronExpression(15);
  const c60 = buildCronExpression(60);
  const c120 = buildCronExpression(120);
  expect(c15).toBe('*/15 * * * *');
  expect(c60).toBe('0 * * * *');
  expect(c120).toBe('0 */2 * * *');
  assert(cron.validate(c15), '15m cron valid');
  assert(cron.validate(c60), '60m cron valid');
  assert(cron.validate(c120), '120m cron valid');
});

console.log('\nTest Suite: Flipkart API, SerpApi & Redirect Resolver');
console.log('─────────────────────────────────────────────────────');

await test('Flipkart API config, PID extraction, and mocked lookup', async () => {
  expect(isFlipkartApiConfigured({})).toBe(false);
  expect(isFlipkartApiConfigured({ FLIPKART_AFFILIATE_ID: 'id', FLIPKART_AFFILIATE_TOKEN: 'tok' })).toBe(true);
  expect(extractFlipkartPidFromUrl('https://www.flipkart.com/iphone-15/p/itm6ac?pid=MOBGTAGPTB3VS24W')).toBe('MOBGTAGPTB3VS24W');
  expect(extractFlipkartPidFromUrl('https://www.flipkart.com/iphone-15/p/itm6ac6485')).toBe('itm6ac6485');

  const parsed = parseFlipkartProduct({
    productBaseInfoV1: {
      productId: 'MOBGTAGPTB3VS24W',
      title: 'Apple iPhone 15',
      productBrand: 'Apple',
      imageUrls: { '400x400': 'https://rukminim2.flixcart.com/image/test.jpeg' },
      flipkartSpecialPrice: { amount: 65999, currency: 'INR' },
      inStock: true,
      productUrl: 'https://www.flipkart.com/apple-iphone-15/p/itm6ac?pid=MOBGTAGPTB3VS24W',
    },
  });
  expect(parsed.price).toBe(65999);
  expect(parsed.brand).toBe('Apple');

  const res = await getFlipkartItemByPid('MOBGTAGPTB3VS24W', {
    env: { FLIPKART_AFFILIATE_ID: 'id', FLIPKART_AFFILIATE_TOKEN: 'tok' },
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        productBaseInfoV1: {
          productId: 'MOBGTAGPTB3VS24W',
          title: 'Apple iPhone 15',
          flipkartSellingPrice: { amount: 66999, currency: 'INR' },
          inStock: true,
        },
      }),
    }),
  });
  expect(res.ok).toBe(true);
  expect(res.item.price).toBe(66999);
});

await test('SerpApi shopping parser prioritizes matching store and parses INR price', async () => {
  expect(isSerpApiConfigured({})).toBe(false);
  expect(isSerpApiConfigured({ SERPAPI_KEY: 'test_key' })).toBe(true);

  const sorted = parseSerpApiShoppingResults(
    [
      { title: 'iPhone 15', source: 'Croma', extracted_price: 70900, link: 'https://croma.com/p/1' },
      { title: 'iPhone 15', source: 'Flipkart', price: '₹65,999', link: 'https://flipkart.com/p/1' },
    ],
    { store: 'flipkart', storeDomain: 'flipkart.com' }
  );
  expect(sorted[0].source).toBe('Flipkart');
  expect(sorted[0].price).toBe(65999);

  const res = await searchSerpApiShopping('iPhone 15', {
    env: { SERPAPI_KEY: 'test_key' },
    store: 'flipkart',
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        shopping_results: [
          { title: 'Apple iPhone 15', source: 'Flipkart', extracted_price: 65999, product_link: 'https://www.flipkart.com/p/itm1' },
        ],
      }),
    }),
  });
  expect(res.ok).toBe(true);
  expect(res.items[0].price).toBe(65999);
});

await test('resolveShortProductUrl follows redirect Location headers for short links', async () => {
  const resolved = await resolveShortProductUrl('https://dl.flipkart.com/s/abc123', {
    fetchImpl: async () => ({
      status: 302,
      headers: { get: (name) => (name.toLowerCase() === 'location' ? 'https://www.flipkart.com/apple-iphone-15/p/itm6ac?pid=MOBGTAGPTB3VS24W' : null) },
    }),
  });
  expect(resolved).toBe('https://www.flipkart.com/apple-iphone-15/p/itm6ac?pid=MOBGTAGPTB3VS24W');
});

await test('extractLinkPreviewFromHtml parses JSON-LD, Amazon landingImage, and stops on CAPTCHA', () => {
  const fkHtml = `
    <html><head>
      <meta property="og:title" content="Buy Apple iPhone 15 Online" />
      <meta property="og:image" content="https://rukmini1.flixcart.com/image/iphone15.jpg" />
      <script type="application/ld+json">
        {"@type":"Product","name":"Apple iPhone 15 (Black, 128 GB)","brand":{"name":"APPLE"},"image":["https://rukmini1.flixcart.com/image/1500/iphone15.jpg"],"offers":{"price":59900,"priceCurrency":"INR","availability":"http://schema.org/InStock"}}
      </script>
    </head></html>`;
  const fk = extractLinkPreviewFromHtml(fkHtml, 'https://www.flipkart.com/apple-iphone-15/p/itm1');
  expect(fk.blocked).toBe(false);
  expect(fk.title).toBe('Apple iPhone 15 (Black, 128 GB)');
  expect(fk.brand).toBe('APPLE');
  expect(fk.imageUrl).toBe('https://rukmini1.flixcart.com/image/1500/iphone15.jpg');
  expect(fk.price).toBe(59900);
  expect(fk.inStock).toBe(true);

  const amzHtml = `
    <html><head><title>Apple iPhone 15 : Amazon.in</title></head>
    <body><img id="landingImage" data-a-dynamic-image="{&quot;https://m.media-amazon.com/images/I/iphone.jpg&quot;:[500,500]}" /></body></html>`;
  const amz = extractLinkPreviewFromHtml(amzHtml, 'https://www.amazon.in/dp/B0CHX1W1XY');
  expect(amz.imageUrl).toBe('https://m.media-amazon.com/images/I/iphone.jpg');
  expect(amz.title).toBe('Apple iPhone 15');

  const blocked = extractLinkPreviewFromHtml('<html><head><title>Robot Check</title></head><body>Enter the characters below (CAPTCHA)</body></html>');
  expect(blocked.blocked).toBe(true);
});

await test('getCatalogSuggestions and buildStoreSearchLinks support multi-token search and Indian stores', () => {
  const sugg = getCatalogSuggestions('iphone 15');
  assert(sugg.some((s) => s.name === 'Apple iPhone 15'), 'Should suggest Apple iPhone 15');

  const links = buildStoreSearchLinks('iphone 15');
  const stores = links.map((l) => l.store);
  assert(stores.includes('amazon_in') && stores.includes('flipkart') && stores.includes('croma'), 'Should include major Indian stores');
  expect(links.find((l) => l.store === 'flipkart').searchUrl).toBe('https://www.flipkart.com/search?q=iphone%2015');
});

console.log('\n─────────────────────────────');
console.log(`Results: ${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
