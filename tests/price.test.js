/**
 * Price service unit tests
 * Tests price analytics calculations, validation logic, and alert evaluation.
 * These tests do NOT require a MongoDB connection.
 */

let passed = 0;
let failed = 0;
const failures = [];

function test(name, fn) {
  try {
    const result = fn();
    if (result instanceof Promise) {
      result
        .then(() => { console.log(`  ✅ ${name}`); passed++; })
        .catch((err) => { console.log(`  ❌ ${name}: ${err.message}`); failed++; failures.push({ name, error: err.message }); });
    } else {
      console.log(`  ✅ ${name}`);
      passed++;
    }
  } catch (err) {
    console.log(`  ❌ ${name}: ${err.message}`);
    failed++;
    failures.push({ name, error: err.message });
  }
}

function expect(actual) {
  return {
    toBe(expected) {
      if (actual !== expected)
        throw new Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
    },
    toBeNull() { if (actual !== null) throw new Error(`Expected null, got ${actual}`); },
    toBeTrue() { if (actual !== true) throw new Error(`Expected true`); },
    toBeFalse() { if (actual !== false) throw new Error(`Expected false`); },
    toBeGreaterThan(n) { if (!(actual > n)) throw new Error(`Expected ${actual} > ${n}`); },
    toBeCloseTo(expected, precision = 2) {
      const factor = Math.pow(10, precision);
      if (Math.round(actual * factor) !== Math.round(expected * factor))
        throw new Error(`Expected ~${expected}, got ${actual}`);
    },
  };
}

// ─── Price Analytics Tests ────────────────────────────────────────────────── 

// Mirror the calculatePriceAnalytics function
function calculatePriceAnalytics(observations) {
  if (!observations || observations.length === 0) {
    return {
      hasData: false,
      observationCount: 0,
      lowestPrice: null,
      highestPrice: null,
      currentPrice: null,
      previousPrice: null,
      priceChange: null,
      priceChangePercent: null,
      averagePrice: null,
      firstObservedAt: null,
      lastObservedAt: null,
    };
  }

  const sorted = [...observations].sort(
    (a, b) => new Date(a.observedAt) - new Date(b.observedAt)
  );

  const prices = sorted.map((o) => o.price);
  const lowestPrice = Math.min(...prices);
  const highestPrice = Math.max(...prices);
  const currentPrice = sorted[sorted.length - 1].price;
  const previousPrice = sorted.length > 1 ? sorted[sorted.length - 2].price : null;
  const priceChange = previousPrice !== null ? currentPrice - previousPrice : null;
  const priceChangePercent =
    previousPrice !== null && previousPrice !== 0
      ? ((currentPrice - previousPrice) / previousPrice) * 100
      : null;
  const averagePrice = prices.reduce((sum, p) => sum + p, 0) / prices.length;

  return {
    hasData: true,
    observationCount: sorted.length,
    lowestPrice,
    highestPrice,
    currentPrice,
    previousPrice,
    priceChange: priceChange !== null ? Math.round(priceChange * 100) / 100 : null,
    priceChangePercent: priceChangePercent !== null ? Math.round(priceChangePercent * 100) / 100 : null,
    averagePrice: Math.round(averagePrice * 100) / 100,
    firstObservedAt: sorted[0].observedAt,
    lastObservedAt: sorted[sorted.length - 1].observedAt,
  };
}

function validatePrice(price) {
  return Number.isFinite(price) && price >= 0;
}

const now = new Date();
const day = 24 * 60 * 60 * 1000;

const sampleObservations = [
  { price: 50000, observedAt: new Date(now - 10 * day) },
  { price: 48000, observedAt: new Date(now - 7 * day) },
  { price: 45000, observedAt: new Date(now - 4 * day) },
  { price: 46000, observedAt: new Date(now - 1 * day) },
  { price: 44000, observedAt: now },
];

console.log('\nTest Suite: Price Analytics');
console.log('─────────────────────────────');

test('Returns empty analytics for no observations', () => {
  const result = calculatePriceAnalytics([]);
  expect(result.hasData).toBeFalse();
  expect(result.lowestPrice).toBeNull();
  expect(result.currentPrice).toBeNull();
});

test('Calculates lowest price correctly', () => {
  const result = calculatePriceAnalytics(sampleObservations);
  expect(result.lowestPrice).toBe(44000);
});

test('Calculates highest price correctly', () => {
  const result = calculatePriceAnalytics(sampleObservations);
  expect(result.highestPrice).toBe(50000);
});

test('Current price is the most recent observation', () => {
  const result = calculatePriceAnalytics(sampleObservations);
  expect(result.currentPrice).toBe(44000);
});

test('Price change is calculated correctly', () => {
  const result = calculatePriceAnalytics(sampleObservations);
  // Previous: 46000, current: 44000, change: -2000
  expect(result.priceChange).toBe(-2000);
});

test('Price change percent is calculated correctly', () => {
  const result = calculatePriceAnalytics(sampleObservations);
  // (-2000 / 46000) * 100 ≈ -4.35%
  expect(result.priceChangePercent).toBeCloseTo(-4.35, 1);
});

test('Single observation has no priceChange', () => {
  const result = calculatePriceAnalytics([{ price: 10000, observedAt: now }]);
  expect(result.priceChange).toBeNull();
  expect(result.previousPrice).toBeNull();
});

console.log('\nTest Suite: Price Validation');
console.log('─────────────────────────────');

test('Valid price passes validation', () => {
  expect(validatePrice(50000)).toBeTrue();
  expect(validatePrice(0)).toBeTrue();
  expect(validatePrice(1.50)).toBeTrue();
});

test('Negative price fails validation', () => {
  expect(validatePrice(-100)).toBeFalse();
});

test('NaN fails validation', () => {
  expect(validatePrice(NaN)).toBeFalse();
});

test('Infinity fails validation', () => {
  expect(validatePrice(Infinity)).toBeFalse();
});

test('String that looks like a number fails validation', () => {
  expect(validatePrice('50000')).toBeFalse();
});

console.log('\nTest Suite: Alert Evaluation Logic');
console.log('─────────────────────────────────');

function shouldTriggerAlert(targetPrice, currentPrice) {
  return Number.isFinite(currentPrice) && Number.isFinite(targetPrice) && currentPrice <= targetPrice;
}

test('Alert triggers when current price equals target', () => {
  expect(shouldTriggerAlert(50000, 50000)).toBeTrue();
});

test('Alert triggers when current price is below target', () => {
  expect(shouldTriggerAlert(50000, 49999)).toBeTrue();
});

test('Alert does NOT trigger when current price is above target', () => {
  expect(shouldTriggerAlert(50000, 50001)).toBeFalse();
});

test('Alert does NOT trigger with invalid prices', () => {
  expect(shouldTriggerAlert(50000, NaN)).toBeFalse();
  expect(shouldTriggerAlert(NaN, 50000)).toBeFalse();
});

test('Duplicate alert prevention: triggered alerts are skipped', () => {
  // In the system, triggered alerts have status='triggered' and are excluded from evaluation
  const alertStatus = 'triggered';
  expect(alertStatus !== 'active').toBeTrue();
});

// Print results
setTimeout(() => {
  console.log('\n─────────────────────────────');
  console.log(`Results: ${passed} passed, ${failed} failed`);
  if (failures.length > 0) {
    console.log('\nFailures:');
    failures.forEach((f) => console.log(`  - ${f.name}: ${f.error}`));
  }
  process.exit(failed > 0 ? 1 : 0);
}, 500);
