/** The rules behind group practice, flashcards and readiness figures. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cardsFrom } from '@campus/core/cards/lines';
import { GRADES, NEW_CARD, review, waits } from '@campus/core/cards/schedule';
import { STARTER_DECKS } from '@campus/core/cards/starters';
import { KIND_META, phaseAt, statusOf, type Timed } from '@campus/core/practice/kinds';
import { PRACTICE_TOPICS } from '@campus/core/practice/topics';
import { mergeSmall, protect, shown, type Counted } from '@/lib/readiness/protect';

const NOW = new Date('2026-12-24T14:00:00Z');
const later = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);

test('a card known well waits longer each time, and a forgotten one starts again', () => {
  const [first, second, third] = ['good', 'good', 'good'].reduce<Array<ReturnType<typeof review>>>((all, grade) => [...all, review(all.at(-1) ?? NEW_CARD, grade as 'good', NOW)], []);
  assert.deepEqual([first.interval, second.interval, third.interval], [2, 5, 13]);
  const lapsed = review(third, 'again', NOW);
  assert.deepEqual([lapsed.interval, lapsed.lapses, lapsed.due.getTime() - NOW.getTime()], [0, 1, 600_000]);
  assert.ok(lapsed.ease < third.ease);
  for (const from of [NEW_CARD, first, third]) {
    const [again, hard, good, easy] = GRADES.map((grade) => review(from, grade, NOW).interval);
    assert.ok(again < hard && hard <= good && good < easy, `${again} ${hard} ${good} ${easy}`);
  }
  assert.equal(review({ interval: 360, ease: 3, reps: 9, lapses: 0 }, 'easy', NOW).interval, 365);
  assert.deepEqual(waits(NEW_CARD, NOW), { again: '10 min', hard: '1 day', good: '2 days', easy: '4 days' });
});

test('pasted lines become cards, from a spreadsheet or typed', () => {
  assert.deepEqual(cardsFrom('What is CAGR? :: A steady rate\nNPV\tValue added\nEBITDA | Profit before\n\nno answer here\nRatio a:b :: c'), {
    cards: [{ front: 'What is CAGR?', back: 'A steady rate' }, { front: 'NPV', back: 'Value added' }, { front: 'EBITDA', back: 'Profit before' }, { front: 'Ratio a:b', back: 'c' }], skipped: 1,
  });
});

test('a practice moves on by the clock alone', () => {
  const group = (over: Partial<Timed> = {}): Timed => ({ kind: 'gd', minutes: 10, startsAt: NOW, members: [{ hereAt: NOW }, { hereAt: NOW }, {}], ...over });
  assert.equal(statusOf(group(), later(-60)), 'open');
  assert.equal(statusOf(group(), later(121)), 'missed');
  const begun = group({ startedAt: NOW });
  assert.deepEqual([1, 5, 13].map((at) => phaseAt(begun, later(at))?.phase.id), ['prepare', 'work', 'close']);
  assert.deepEqual([13, 15, 15 + 24 * 60].map((at) => statusOf(begun, later(at))), ['running', 'rating', 'finished']);
  assert.equal(statusOf({ ...begun, members: [{ hereAt: NOW, ratedAt: NOW }, { hereAt: NOW, ratedAt: NOW }, {}] }, later(15)), 'finished');
  assert.equal(statusOf({ ...begun, cancelledAt: NOW }, later(1)), 'cancelled');
});

test('every topic can be used, and every case comes with its answers', () => {
  assert.equal(new Set(PRACTICE_TOPICS.map(({ id }) => id)).size, PRACTICE_TOPICS.length);
  for (const topic of PRACTICE_TOPICS) {
    assert.ok(topic.title.length <= 160, topic.id);
    assert.equal(Boolean(topic.notes && topic.prompt), KIND_META[topic.kind].led, topic.id);
  }
  for (const deck of STARTER_DECKS) for (const [front, back] of deck.cards) assert.ok(front.length <= 500 && back.length <= 1500, front);
});

const group = (key: string, people: number, done: number): Counted => ({ key, label: key, people, done: { cv: done } });

test('no figure is about fewer than five people', () => {
  assert.equal(protect([group('a', 9, 5)]), null);
  // Of exactly five, "all but fewer than five" could only be all five.
  assert.deepEqual([shown(5, 5), shown(0, 9), shown(5, 10)], ['held', 'held', 50]);
  assert.deepEqual(protect([group('a', 18, 2), group('b', 5, 5)])?.groups.map(({ shares }) => shares.cv), ['few', 'held']);
  assert.deepEqual([shown(0, 40), shown(4, 40), shown(36, 40), shown(40, 40), shown(20, 40), shown(13, 40)], ['few', 'few', 'most', 'most', 50, 35]);
  // Two small groups join; one small group takes the next smallest with it.
  assert.deepEqual(mergeSmall([group('a', 30, 0), group('b', 3, 0), group('c', 2, 0)]).map(({ people }) => people), [30, 5]);
  assert.deepEqual(mergeSmall([group('a', 30, 0), group('b', 9, 0), group('c', 1, 0)]).map(({ people }) => people), [30, 10]);
  assert.deepEqual(protect([group('a', 30, 10), group('b', 1, 1)])?.groups, [], 'the rest would be that one person');
});

test('a figure held back cannot be worked out from the others', () => {
  const safe = protect([group('a', 40, 20), group('b', 30, 15), group('c', 10, 1)]);
  assert.deepEqual(safe?.groups.map(({ shares }) => shares.cv), [50, 'held', 'few']);
  // Two in words already hide each other.
  assert.deepEqual(protect([group('a', 40, 20), group('b', 30, 2), group('c', 10, 1)])?.groups.map(({ shares }) => shares.cv), [50, 'few', 'few']);
  for (let i = 0; i < 300; i += 1) {
    const rows = Array.from({ length: 1 + (i % 6) }, (_, j) => { const people = (i * 7 + j * 13) % 23; return group(String(j), people, people ? (i * 5 + j * 11) % (people + 1) : 0); });
    const result = protect(rows);
    if (!result) continue;
    for (const { people } of [result.all, ...result.groups]) assert.ok(people >= 5);
    for (const { people, shares } of result.groups) if (people < 10) assert.equal(shares.cv, 'held');
    if (result.groups.length) assert.notEqual(result.groups.filter(({ shares }) => typeof shares.cv !== 'number').length, 1);
  }
});
