/** Counting without keeping much, and without flattering anyone. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { verdictOn } from '@campus/core/reporting/pilot';
import { matured, percentOf } from '@campus/core/reporting/span';
import { visitChange } from '@campus/core/reporting/visits';

const at = (text: string) => new Date(text);
/** Midnight in India. */
const FIRST = at('2026-01-04T18:30:00Z');

test('only the first, the next and the latest day someone came are kept', () => {
  const morning = visitChange(undefined, at('2026-01-05T04:00:00Z'));
  assert.deepEqual(morning, { first: FIRST, last: FIRST });
  const visits = { first: FIRST, last: FIRST };
  assert.equal(visitChange(visits, at('2026-01-05T18:00:00Z')), null, 'the same day in India');
  const second = at('2026-01-05T18:30:00Z');
  assert.deepEqual(visitChange(visits, at('2026-01-05T18:40:00Z')), { second, last: second }, 'past midnight in India, and still the 5th in London');
  const later = visitChange({ first: FIRST, second, last: second }, at('2026-03-01T10:00:00Z'));
  assert.deepEqual(Object.keys(later!), ['last']);
});

test('a share is rounded down, and nothing out of nothing is not zero', () => {
  assert.equal(percentOf({ count: 299, of: 1000 }), 29);
  assert.equal(percentOf({ count: 0, of: 0 }), null);
  assert.equal(verdictOn({ count: 0, of: 0 }, 30), 'too_early');
  assert.equal(verdictOn({ count: 299, of: 1000 }, 30), 'not_yet');
  assert.equal(verdictOn({ count: 3, of: 10 }, 30), 'met');
});

test('people are counted once their time is up', () => {
  const span = matured({ from: at('2026-01-31T00:00:00Z'), to: at('2026-03-02T00:00:00Z') }, 30);
  assert.deepEqual(span, { from: at('2026-01-01T00:00:00Z'), to: at('2026-01-31T00:00:00Z') });
});
