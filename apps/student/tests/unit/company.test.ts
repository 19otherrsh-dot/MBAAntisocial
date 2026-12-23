import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { companyKeyOf } from '@campus/core/company';

const migration = createRequire(import.meta.url)('../../../../migrations/20261223000100-company-keys.cjs') as {
  companyKeyOf: (name: string) => string;
};

test('every way of writing one employer reaches the same key', () => {
  const same = [
    ['McKinsey & Co.', 'mckinsey and company', 'McKinsey'],
    ['Bain & Company', 'BAIN', 'Bain & Co'],
    ['Boston Consulting Group', 'BCG', 'Boston Consulting Group (India) Pvt. Ltd.'],
    ['Hindustan Unilever Limited', 'HUL'],
    ['P&G', 'Procter & Gamble', 'Procter and Gamble India'],
    ['JPMorgan Chase & Co.', 'JPMC', 'JPMorgan'],
  ];
  for (const names of same) assert.equal(new Set(names.map(companyKeyOf)).size, 1, names.join(' | '));
});

test('different employers stay apart, and odd names are safe', () => {
  assert.notEqual(companyKeyOf('Tata Steel'), companyKeyOf('Tata Motors'));
  assert.notEqual(companyKeyOf('Standard Chartered'), companyKeyOf('Standard'));
  assert.equal(companyKeyOf('Brand & Land'), 'brandandland');
  assert.equal(companyKeyOf('constructor'), 'constructor');
  assert.equal(companyKeyOf('& Co.'), '');
});

test('the migration keys names exactly as the app does today', () => {
  for (const name of ['Bain & Company', 'BCG', 'Goldman Sachs', 'Ernst & Young LLP', 'Flipkart', 'ITC Ltd', '']) {
    assert.equal(migration.companyKeyOf(name), companyKeyOf(name), name);
  }
});
