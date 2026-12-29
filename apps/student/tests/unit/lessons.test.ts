import { test } from 'node:test';
import assert from 'node:assert/strict';
import { courseOf, EVERY_UNIT, itemAt, itemsOf, lessonOf, reviewOf } from '@campus/core/lessons/course';
import { isRight, starsFor, type Answer } from '@campus/core/lessons/mark';
import { layOut } from '@campus/core/lessons/service';
import { GAP, type Exercise, type Item } from '@campus/core/lessons/types';
import { PORTAL_IDS } from '@campus/core/portals';
import { asNumber, shareOf } from '@campus/core/lessons/figures';
import { exerciseSchema, fromLines, lessonSchema, LIMITS } from '@campus/core/lessons/write';

const everyItem: Item[] = EVERY_UNIT.flatMap(({ lessons }) => lessons.flatMap(itemsOf));
const distinct = (all: readonly string[]) => new Set(all.map((each) => each.trim().toLowerCase())).size === all.length;

/** What someone who knows it all would answer. */
export const rightAnswer = (exercise: Exercise): Answer => {
  if (exercise.kind === 'judge') return exercise.so;
  if (exercise.kind === 'order') return exercise.steps.map((_, index) => index);
  if (exercise.kind === 'match') return exercise.pairs.map((_, index): [number, number] => [index, index]);
  return 0;
};

test('every field has a course that starts with its own subject, and no two things share a name', () => {
  for (const portal of PORTAL_IDS) {
    const units = courseOf(portal);
    assert.ok(units.length >= 5, portal);
    for (const { lessons } of units) assert.equal(lessons.length, 3);
    if (portal !== 'general') assert.ok(!courseOf('general').includes(units[0]), portal);
  }
  assert.ok(distinct(EVERY_UNIT.flatMap((unit) => [reviewOf(unit), ...unit.lessons.map(({ id }) => id)])));
  assert.ok(distinct(everyItem.map(({ ref }) => ref)));
  assert.ok(everyItem.length >= 300);
});

test('every exercise can be answered, and fits on a phone', () => {
  for (const { lessons } of EVERY_UNIT) for (const { id, exercises } of lessons) assert.ok(exercises.length >= 6 && new Set(exercises.map(({ kind }) => kind)).size >= 3, id);
  for (const item of everyItem) {
    const { ref } = item;
    if (item.kind === 'choose' || item.kind === 'fill') {
      assert.ok(distinct(item.options) && item.options.length >= 3 && item.options.length <= 4, ref);
      assert.ok(item.options.every((option) => option.length <= 80), ref);
    }
    if (item.kind === 'fill') assert.equal(item.text.split(GAP).length, 2, ref);
    if (item.kind === 'match') {
      assert.equal(item.pairs.length, 4, ref);
      assert.ok(distinct(item.pairs.map(([left]) => left)) && distinct(item.pairs.map(([, right]) => right)), ref);
      assert.ok(item.pairs.flat().every((text) => text.length <= 60), ref);
    } else assert.ok(item.why.length > 10, `${ref} does not say why`);
    if (item.kind === 'order') assert.ok(distinct(item.steps) && item.steps.length >= 3 && item.steps.length <= 6, ref);
    assert.ok(item.why.length <= 170, `${ref} says too much: ${item.why.length}`);
  }
});

test('the right answer is right, and anything else is not', () => {
  for (const item of everyItem) {
    assert.equal(isRight(item, rightAnswer(item)), true, item.ref);
    const wrong: Answer = item.kind === 'judge' ? !item.so : item.kind === 'order' ? [1, 0, ...item.steps.slice(2).map((_, index) => index + 2)] : item.kind === 'match' ? [[0, 1], [0, 0], [1, 1], [2, 2], [3, 3]] : 1;
    assert.equal(isRight(item, wrong), false, item.ref);
    assert.equal(itemAt(item.ref)?.ref, item.ref);
    assert.ok(item.ref.startsWith(`${lessonOf(item.ref)}.`));
  }
  const pairs = everyItem.find(({ kind }) => kind === 'match')!;
  // Nothing tried, and the same pair four times, are not four pairs.
  assert.equal(isRight(pairs, []), false);
  assert.equal(isRight(pairs, [[0, 0], [0, 0], [0, 0], [0, 0]]), false);
  assert.deepEqual([0, 1, 2, 3, 6].map(starsFor), [3, 2, 2, 1, 1]);
});

test('one thing is next, each lesson opens the one after it, and every unit can be started', () => {
  const units = courseOf('law');
  const states = (stars: Record<string, number>) => layOut(units, new Map(Object.entries(stars)));
  const fresh = states({});
  assert.deepEqual(fresh.units[0].stops.map(({ state }) => state), ['next', 'locked', 'locked', 'locked']);
  assert.deepEqual(fresh.units[3].stops.map(({ state }) => state), ['open', 'locked', 'locked', 'locked']);
  assert.equal(fresh.next?.id, units[0].lessons[0].id);
  assert.deepEqual([fresh.done, fresh.total], [0, units.length * 4]);

  const [first, second, third] = units[0].lessons.map(({ id }) => id);
  const further = states({ [first]: 3, [second]: 1, [third]: 2 });
  assert.deepEqual(further.units[0].stops.map(({ state }) => state), ['done', 'done', 'done', 'next']);
  const finished = states(Object.fromEntries(units.flatMap((unit) => [...unit.lessons.map(({ id }) => id), reviewOf(unit)]).map((id) => [id, 3])));
  assert.equal(finished.next, null);
  assert.equal(finished.done, finished.total);
});

test('what a college writes is held to the same rules as ours, and ours pass them', () => {
  for (const item of everyItem) { const read = exerciseSchema.safeParse(item); assert.ok(read.success, `${item.ref}: ${read.error?.issues[0]?.message}`); }
  const refused = (question: object, about: RegExp) => assert.match(exerciseSchema.safeParse(question).error?.issues[0].message ?? 'accepted', about);
  refused({ kind: 'choose', ask: 'Which?', options: ['Yes'] }, /at least one wrong/);
  refused({ kind: 'choose', ask: 'Which?', options: ['Yes', ' yes '] }, /the same/);
  refused({ kind: 'choose', ask: ' ', options: ['Yes', 'No'] }, /Write the question/);
  refused({ kind: 'fill', text: 'No gap here', options: ['a', 'b'] }, /one gap/);
  refused({ kind: 'fill', text: '___ and ___', options: ['a', 'b'] }, /one gap/);
  refused({ kind: 'match', ask: 'Match', pairs: [['a', '1'], ['b', '1'], ['c', '3']] }, /the same/);
  refused({ kind: 'order', ask: 'Order', steps: ['a', 'b'] }, /at least three/);
  refused({ kind: 'essay', ask: 'Discuss' }, /./);
  assert.equal(lessonSchema.safeParse({ title: 'Long', exercises: Array.from({ length: LIMITS.questions + 1 }, () => ({ kind: 'judge', say: 'x', so: true })) }).success, false);
});

test('rows from a spreadsheet become questions, and a row that cannot says why', () => {
  const { questions, trouble } = fromLines([
    'How long is it?\t20 minutes\tAn hour\tFive minutes\t\tShort, so lead with your best.', '',
    'Anything goes at the interview. | False | Look it up first.', 'It takes ___ rounds. | three | two', 'What next?', 'Same? | Yes | yes',
  ].join('\r\n'));
  assert.deepEqual(questions.map(({ kind, why }) => [kind, why]), [['choose', 'Short, so lead with your best.'], ['judge', 'Look it up first.'], ['fill', '']]);
  assert.deepEqual(questions[0].kind === 'choose' && questions[0].options, ['20 minutes', 'An hour', 'Five minutes']);
  assert.deepEqual(trouble.map(({ line }) => line), [5, 6]);
  assert.deepEqual(fromLines(''), { questions: [], trouble: [] });
});

test('a share is never about someone in particular', () => {
  assert.deepEqual([shareOf(9, 9), shareOf(5, 10), shareOf(40, 40), shareOf(0, 40), shareOf(39, 40), shareOf(37, 80)], [null, 50, 'nearly_all', 'nearly_none', 'nearly_all', 50]);
  assert.deepEqual([asNumber('nearly_all'), asNumber('nearly_none'), asNumber(30)], [100, 0, 30]);
});
