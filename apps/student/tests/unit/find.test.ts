import test from 'node:test';
import assert from 'node:assert/strict';
import { menuFor, NAV_GROUPS } from '@/components/layout/navigation';
import { pagesFor } from '@/lib/client/find';
import { isLaterRepeat } from '@/lib/tasks/repeats';
import { portalOf } from '@campus/core/portals';

const items = NAV_GROUPS.flatMap((group) => group.items);
const found = (typed: string) => pagesFor(items, typed).map(({ href }) => href);

test('quick find lists the whole menu until something is typed', () => {
  assert.deepEqual(found('  '), items.map(({ href }) => href));
});

test('what a page is called comes before what is said about it', () => {
  assert.equal(found('re')[0], '/referrals');
  assert.equal(found('intel')[0], '/intel');
  assert.ok(found('intel').includes('/offer-intel'));
  // "Questions" is nowhere in the name, and only in passing for the AI interview.
  assert.deepEqual(found('question'), ['/intel', '/ai-interview']);
});

test('people find a page by the word they would use for it', () => {
  for (const [typed, href] of [['salary', '/offer-intel'], ['resume', '/resume-roast'], ['contacts', '/black-book'], ['leaderboard', '/leaderboard'], ['todo', '/tasks'], ['applications', '/pipeline'], ['past papers', '/resources']]) {
    assert.equal(found(typed)[0], href, typed);
  }
  assert.deepEqual(found('zzz'), []);
});

test('each field finds pages by its own words for them', () => {
  const law = menuFor(portalOf('law')).flatMap((group) => group.items);
  assert.equal(pagesFor(law, 'moots')[0].href, '/comps');
});

test('a habit is something to do on its day, and not two weeks early', () => {
  const now = new Date('2026-12-27T09:00:00+05:30');
  const habit = (dueAt: string) => isLaterRepeat({ dueAt, recurrenceParent: 'x' }, now);
  assert.equal(habit('2026-12-27T23:00:00+05:30'), false);
  assert.equal(habit('2026-12-28T23:00:00+05:30'), true);
  // One that was missed still shows, and so does anything that is not a habit.
  assert.equal(habit('2026-12-20T23:00:00+05:30'), false);
  assert.equal(isLaterRepeat({ dueAt: '2027-01-20T23:00:00+05:30' }, now), false);
});
