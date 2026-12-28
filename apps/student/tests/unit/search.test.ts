import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matching, wordsIn } from '@campus/core/search/words';

const finds = (typed: string, ...text: string[]) => {
  const { words } = matching(typed) as { words?: { $all: RegExp[] } };
  const kept = wordsIn(text);
  return Boolean(words?.$all.every((wanted) => kept.some((word) => wanted.test(word))));
};

test('the beginning of a word is enough, and every word has to be there', () => {
  assert.ok(finds('mark', 'Marketing Management'));
  assert.ok(finds('mark man', 'Marketing Management'));
  assert.ok(!finds('mark law', 'Marketing Management'));
  assert.ok(!finds('keting', 'Marketing Management'));
});

test('an ending makes no difference, and a short word is left whole', () => {
  for (const [typed, text] of [['pricing', 'How would you price a cab?'], ['companies', 'Which company?'], ['markets', 'Marketing'], ['guesstimates', 'A guesstimate'], ['sized', 'Sized the market']] as const) assert.ok(finds(typed, text), typed);
  assert.ok(!finds('string', 'Strategy'), 'nothing like four letters would be left');
});

test('small words, accents and capitals do not get in the way', () => {
  assert.ok(finds('the market for umbrellas', 'Size the umbrella market.'));
  assert.ok(finds('cafe', 'Café Coffee Day'));
  assert.ok(finds('हिन्दी', 'हिन्दी के नोट्स'));
  assert.deepEqual(matching('?! x'), { _id: null });
});

test('what someone types is never read as a pattern', () => {
  assert.ok(!finds('.*', 'Anything'));
  assert.deepEqual((matching('c++ (a|b)+$ data') as { words: { $all: RegExp[] } }).words.$all.map(String), ['/^data/']);
});

test('one long text cannot fill the index', () => {
  assert.equal(wordsIn([Array.from({ length: 1000 }, (_, i) => `word${i}`).join(' ')]).length, 400);
});
