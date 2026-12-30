/**
 * CSV validation unit tests
 * Tests the CSV import validation logic without requiring a database connection.
 */

let passed = 0;
let failed = 0;
const failures = [];

function test(name, fn) {
  try {
    fn();
    console.log(`  ✅ ${name}`);
    passed++;
  } catch (err) {
    console.log(`  ❌ ${name}: ${err.message}`);
    failed++;
    failures.push({ name, error: err.message });
  }
}

function expect(actual) {
  return {
    toBe(expected) {
      if (actual !== expected) throw new Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
    },
    toBeTrue() { if (actual !== true) throw new Error(`Expected true, got ${actual}`); },
    toBeFalse() { if (actual !== false) throw new Error(`Expected false, got ${actual}`); },
    toBeGreaterThan(n) { if (!(actual > n)) throw new Error(`Expected ${actual} > ${n}`); },
    toHaveLength(n) { if (actual.length !== n) throw new Error(`Expected length ${n}, got ${actual.length}`); },
    toBeEmpty() { if (!Array.isArray(actual) || actual.length !== 0) throw new Error(`Expected empty array, got ${JSON.stringify(actual)}`); },
  };
}

// ─── Validation logic (mirrors importService.js) ─────────────────────────────

const VALID_STORES = ['amazon_in', 'flipkart'];
const VALID_CURRENCIES = ['INR'];
const REQUIRED_COLUMNS = ['product_name', 'store', 'price', 'observed_at'];

function validateRow(row) {
  const errors = [];

  if (!row.product_name) errors.push('product_name is required');

  if (!row.store) {
    errors.push('store is required');
  } else if (!VALID_STORES.includes(row.store.toLowerCase())) {
    errors.push(`Invalid store "${row.store}"`);
  }

  if (!row.price) {
    errors.push('price is required');
  } else {
    const price = parseFloat(row.price);
    if (!Number.isFinite(price) || price < 0) {
      errors.push(`Invalid price "${row.price}"`);
    }
  }

  if (!row.observed_at) {
    errors.push('observed_at is required');
  } else {
    const date = new Date(row.observed_at);
    if (isNaN(date.getTime())) {
      errors.push(`Invalid date "${row.observed_at}"`);
    } else if (date > new Date()) {
      errors.push(`Date is in the future`);
    }
  }

  if (row.currency && !VALID_CURRENCIES.includes(row.currency.toUpperCase())) {
    errors.push(`Invalid currency "${row.currency}"`);
  }

  return errors;
}

function validateHeaders(headers) {
  return REQUIRED_COLUMNS.filter((col) => !headers.map((h) => h.toLowerCase()).includes(col));
}

// ─── Tests ───────────────────────────────────────────────────────────────────

console.log('\nTest Suite: CSV Validation');
console.log('─────────────────────────────');

test('Valid row passes all validation', () => {
  const errors = validateRow({
    product_name: 'Samsung Galaxy S24',
    store: 'amazon_in',
    price: '79999',
    observed_at: '2024-01-15T10:30:00Z',
    currency: 'INR',
  });
  expect(errors).toBeEmpty();
});

test('Missing product_name fails validation', () => {
  const errors = validateRow({
    store: 'amazon_in',
    price: '79999',
    observed_at: '2024-01-15T10:30:00Z',
  });
  expect(errors.length).toBeGreaterThan(0);
  expect(errors[0]).toBe('product_name is required');
});

test('Invalid store fails validation', () => {
  const errors = validateRow({
    product_name: 'Test',
    store: 'meesho',
    price: '1000',
    observed_at: '2024-01-15T10:30:00Z',
  });
  expect(errors.length).toBeGreaterThan(0);
});

test('Negative price fails validation', () => {
  const errors = validateRow({
    product_name: 'Test',
    store: 'flipkart',
    price: '-500',
    observed_at: '2024-01-15T10:30:00Z',
  });
  expect(errors.length).toBeGreaterThan(0);
});

test('Non-numeric price fails validation', () => {
  const errors = validateRow({
    product_name: 'Test',
    store: 'flipkart',
    price: 'abc',
    observed_at: '2024-01-15T10:30:00Z',
  });
  expect(errors.length).toBeGreaterThan(0);
});

test('Future date fails validation', () => {
  const futureDate = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  const errors = validateRow({
    product_name: 'Test',
    store: 'amazon_in',
    price: '1000',
    observed_at: futureDate,
  });
  expect(errors.length).toBeGreaterThan(0);
});

test('Invalid date format fails validation', () => {
  const errors = validateRow({
    product_name: 'Test',
    store: 'amazon_in',
    price: '1000',
    observed_at: 'not-a-date',
  });
  expect(errors.length).toBeGreaterThan(0);
});

test('Invalid currency fails validation', () => {
  const errors = validateRow({
    product_name: 'Test',
    store: 'amazon_in',
    price: '1000',
    observed_at: '2024-01-15T10:30:00Z',
    currency: 'USD',
  });
  expect(errors.length).toBeGreaterThan(0);
});

test('Missing required columns are detected', () => {
  const headers = ['product_name', 'store']; // Missing price, observed_at
  const missing = validateHeaders(headers);
  expect(missing.length).toBe(2);
});

test('All required columns present passes header validation', () => {
  const headers = ['product_name', 'store', 'price', 'observed_at', 'brand', 'category'];
  const missing = validateHeaders(headers);
  expect(missing).toBeEmpty();
});

console.log('\n─────────────────────────────');
console.log(`Results: ${passed} passed, ${failed} failed`);
if (failures.length > 0) {
  console.log('\nFailures:');
  failures.forEach((f) => console.log(`  - ${f.name}: ${f.error}`));
}
process.exit(failed > 0 ? 1 : 0);
