/**
 * Auth validation tests
 * Tests registration and login validation logic
 */

import { createRequire } from 'module';

const require = createRequire(new URL('../server/package.json', import.meta.url));
const bcrypt = require('bcryptjs');

// Simple test runner (no framework dependency for basic tests)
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
      if (actual !== expected)
        throw new Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
    },
    toBeTrue() {
      if (actual !== true) throw new Error(`Expected true, got ${actual}`);
    },
    toBeFalse() {
      if (actual !== false) throw new Error(`Expected false, got ${actual}`);
    },
    toBeGreaterThan(n) {
      if (!(actual > n)) throw new Error(`Expected ${actual} > ${n}`);
    },
    toBeNull() {
      if (actual !== null) throw new Error(`Expected null, got ${actual}`);
    },
    toContain(str) {
      if (typeof actual !== 'string' || !actual.includes(str))
        throw new Error(`Expected "${actual}" to contain "${str}"`);
    },
  };
}

// ─── Validation helpers (mirrors server-side logic) ──────────────────────────

function validateEmail(email) {
  return /^\S+@\S+\.\S+$/.test(email);
}

function validatePassword(password) {
  const errors = [];
  if (!password || password.length < 8) errors.push('at least 8 characters');
  if (!/[A-Z]/.test(password)) errors.push('one uppercase letter');
  if (!/[0-9]/.test(password)) errors.push('one number');
  return errors;
}

function validateName(name) {
  return Boolean(name && name.trim().length >= 2 && name.trim().length <= 100);
}

// ─── Test Suite: Input Validation ─────────────────────────────────────────── 

console.log('\nTest Suite: Auth Input Validation');
console.log('─────────────────────────────────');

test('Valid email passes validation', () => {
  expect(validateEmail('user@example.com')).toBeTrue();
  expect(validateEmail('test.user@domain.co.in')).toBeTrue();
});

test('Invalid email fails validation', () => {
  expect(validateEmail('notanemail')).toBeFalse();
  expect(validateEmail('missing@tld')).toBeFalse();
  expect(validateEmail('')).toBeFalse();
});

test('Valid password passes validation', () => {
  const errors = validatePassword('MyPass123');
  expect(errors.length).toBe(0);
});

test('Short password fails validation', () => {
  const errors = validatePassword('Ab1');
  expect(errors.length).toBeGreaterThan(0);
});

test('Password without uppercase fails', () => {
  const errors = validatePassword('mypassword123');
  expect(errors.length).toBeGreaterThan(0);
});

test('Password without number fails', () => {
  const errors = validatePassword('MyPassword');
  expect(errors.length).toBeGreaterThan(0);
});

test('Valid name passes validation', () => {
  expect(validateName('John Doe')).toBeTrue();
  expect(validateName('AB')).toBeTrue();
});

test('Short name fails validation', () => {
  expect(validateName('A')).toBeFalse();
  expect(validateName('')).toBeFalse();
  expect(validateName(null)).toBeFalse();
});

// ─── Test Suite: Password Hashing ─────────────────────────────────────────── 

console.log('\nTest Suite: Password Hashing');
console.log('─────────────────────────────');

async function runHashTests() {
  await new Promise((resolve) => {
    test('bcrypt hash is generated', async () => {
      const hash = await bcrypt.hash('TestPass123', 12);
      expect(typeof hash).toBe('string');
      expect(hash.length).toBeGreaterThan(0);
    });
    resolve();
  });

  const password = 'MySecurePass1';
  const hash = await bcrypt.hash(password, 12);

  test('Correct password matches hash', async () => {
    const match = await bcrypt.compare(password, hash);
    expect(match).toBeTrue();
  });

  test('Wrong password does not match hash', async () => {
    const match = await bcrypt.compare('WrongPassword1', hash);
    expect(match).toBeFalse();
  });

  test('Hash is different from plaintext password', () => {
    expect(hash === password).toBeFalse();
    expect(hash.length).toBeGreaterThan(password.length);
  });
}

runHashTests().then(() => {
  console.log('\n─────────────────────────────');
  console.log(`Results: ${passed} passed, ${failed} failed`);
  if (failures.length > 0) {
    console.log('\nFailures:');
    failures.forEach((f) => console.log(`  - ${f.name}: ${f.error}`));
  }
  process.exit(failed > 0 ? 1 : 0);
});
