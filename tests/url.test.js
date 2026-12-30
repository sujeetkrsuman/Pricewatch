/**
 * URL parser unit tests
 * Tests store detection, external product ID extraction, and slug name inference.
 */

import { parseEcommerceUrl } from '../server/src/utils/urlParser.js';

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`  ✅ ${name}`);
    passed++;
  } catch (err) {
    console.log(`  ❌ ${name}: ${err.message}`);
    failed++;
  }
}

function expect(actual) {
  return {
    toBe(expected) {
      if (actual !== expected) {
        throw new Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
      }
    },
    toBeTrue() {
      if (actual !== true) throw new Error(`Expected true, got ${actual}`);
    },
    toBeFalse() {
      if (actual !== false) throw new Error(`Expected false, got ${actual}`);
    },
  };
}

console.log('\nTest Suite: E-commerce URL Parser');
console.log('─────────────────────────────────');

test('Parses Amazon India ASIN and product title', () => {
  const res = parseEcommerceUrl('https://www.amazon.in/Samsung-Galaxy-S24-Smartphone-Titanium/dp/B0CWLW9MBD?tag=test-21');
  expect(res.valid).toBeTrue();
  expect(res.store).toBe('amazon_in');
  expect(res.externalProductId).toBe('B0CWLW9MBD');
  expect(res.normalizedUrl).toBe('https://www.amazon.in/Samsung-Galaxy-S24-Smartphone-Titanium/dp/B0CWLW9MBD');
  expect(res.inferredName).toBe('Samsung Galaxy S24 Smartphone Titanium');
});

test('Parses Flipkart item ID and preserves pid query param', () => {
  const res = parseEcommerceUrl('https://www.flipkart.com/sony-wh-1000xm5-bluetooth-headset/p/itm7f27f92daecd4?pid=ACC123&otracker=search');
  expect(res.valid).toBeTrue();
  expect(res.store).toBe('flipkart');
  expect(res.externalProductId).toBe('ACC123');
  expect(res.normalizedUrl).toBe('https://www.flipkart.com/sony-wh-1000xm5-bluetooth-headset/p/itm7f27f92daecd4?pid=ACC123');
});

test('Detects Myntra and other Indian e-commerce stores', () => {
  const res = parseEcommerceUrl('https://www.myntra.com/shoes/nike/nike-air-max/12345678/buy');
  expect(res.valid).toBeTrue();
  expect(res.store).toBe('myntra');
  expect(res.externalProductId).toBe('12345678');
  expect(res.inferredName).toBe('Nike Air Max');
});

test('Supports arbitrary unknown e-commerce domains as other', () => {
  const res = parseEcommerceUrl('https://shop.example.com/products/wireless-mechanical-keyboard');
  expect(res.valid).toBeTrue();
  expect(res.store).toBe('other');
  expect(res.storeDomain).toBe('shop.example.com');
  expect(res.inferredName).toBe('Wireless Mechanical Keyboard');
});

test('Rejects invalid or empty URLs', () => {
  expect(parseEcommerceUrl('').valid).toBeFalse();
  expect(parseEcommerceUrl('not a valid url').valid).toBeFalse();
  expect(parseEcommerceUrl('ftp://files.example.com/item').valid).toBeFalse();
});

console.log('\n─────────────────────────────');
console.log(`Results: ${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
