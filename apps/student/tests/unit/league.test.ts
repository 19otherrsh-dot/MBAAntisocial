import { test } from 'node:test';
import assert from 'node:assert/strict';
import { climbing, falling, moveOf, placesOf, TABLE_SIZE, TIERS, TOP_TIER, XP_TO_CLIMB } from '@campus/core/league/tiers';

test('the top third goes up, a full table sends five down, and a thin one nobody', () => {
  assert.deepEqual([1, 2, 3, 4, 10, 29, 30].map(climbing), [1, 1, 1, 2, 4, 10, 10]);
  assert.deepEqual([5, 19, 20, 30].map((people) => falling(people, 2)), [0, 0, 5, 5]);
  assert.equal(falling(30, 0), 0, 'there is nothing under the first rung');
  // Nobody can be on both sides.
  for (let people = 1; people <= TABLE_SIZE; people += 1) assert.ok(climbing(people) + falling(people, 3) <= people, String(people));
});

test('going up takes a real week, and stops at the top', () => {
  const move = (place: number, xp: number, tier = 1, people = 30) => moveOf({ place, people, xp, tier });
  assert.deepEqual([move(1, 200), move(10, 90), move(11, 89), move(25, 20), move(26, 15), move(30, 1)], [1, 1, 0, 0, -1, -1]);
  assert.equal(move(1, XP_TO_CLIMB - 1), 0, 'the first of a sleepy table stays');
  assert.equal(move(1, 500, TOP_TIER), 0);
  assert.equal(move(30, 1, 0), 0);
  assert.equal(new Set(TIERS.map(({ name }) => name)).size, TIERS.length);
});

test('the same XP is the same place', () => {
  assert.deepEqual(placesOf([90, 70, 70, 40]), [1, 2, 2, 4]);
  assert.deepEqual(placesOf([]), []);
});
