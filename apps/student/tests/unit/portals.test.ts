/** Every field of study holds together, and what follows from what someone studies. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contrast, shadesOf } from '@campus/core/branding/palette';
import { STARTER_DECKS } from '@campus/core/cards/starters';
import { COMP_CATEGORY_META, PUBLISHED_SESSION_TYPES, ROLE_TRACK_META, ROUND_TYPE_META } from '@campus/core/constants';
import { movedUp } from '@campus/core/membership/new-year';
import { EVERY_PORTAL, isPortal, portalOf } from '@campus/core/portals';
import { batchFor, isSenior, place, portalForCourse, studiesLine, yearNow } from '@campus/core/portals/studies';
import { KIND_META } from '@campus/core/practice/kinds';
import { canSee, menuFor, NAV_GROUPS, tabAt, tabsFor, titleForPath, type Looker } from '@/components/layout/navigation';

const december = new Date('2026-12-25T06:00:00Z');
const july = new Date('2027-07-05T06:00:00Z');

test('every portal offers only things that exist, and something of each kind', () => {
  const pages = new Set(NAV_GROUPS.flatMap(({ items }) => items.map(({ href }) => href)));
  for (const portal of EVERY_PORTAL) {
    const { id } = portal;
    for (const track of portal.tracks) assert.ok(ROLE_TRACK_META[track], `${id}: ${track}`);
    for (const round of portal.rounds) assert.ok(ROUND_TYPE_META[round], `${id}: ${round}`);
    for (const contest of portal.contests) assert.ok(COMP_CATEGORY_META[contest], `${id}: ${contest}`);
    for (const kind of portal.practice) assert.ok(KIND_META[kind], `${id}: ${kind}`);
    for (const session of portal.sessions) assert.ok((PUBLISHED_SESSION_TYPES as readonly string[]).includes(session), `${id}: ${session}`);
    assert.ok(STARTER_DECKS.some(({ track }) => (portal.tracks as readonly string[]).includes(track)), `${id} has no cards to begin with`);
    for (const href of portal.without) assert.ok(pages.has(href), `${id} hides ${href}, which is not a page`);
    for (const list of [portal.tracks, portal.rounds, portal.contests, portal.practice, portal.sessions, portal.courses, portal.departments, portal.exams, portal.terms, portal.highlights]) {
      assert.ok(list.length > 0, `${id} has an empty list`);
      assert.equal(new Set(list.map((item) => JSON.stringify(item))).size, list.length, `${id} says something twice`);
    }
    for (const word of [...Object.values(portal.words), ...Object.values(portal.examples), portal.promise, portal.forWhom]) assert.ok(word.trim(), `${id} leaves a word out`);
  }
});

test('text reads against every portal’s colour, in light and dark', () => {
  for (const { id, colour } of EVERY_PORTAL) {
    const { light, dark } = shadesOf(colour);
    for (const shades of [light, dark]) assert.ok(contrast(shades.accent, shades.onAccent) >= 4.5, `${id}: ${contrast(shades.accent, shades.onAccent)}`);
  }
});

test('the AI is told its limits where people could be hurt', () => {
  for (const id of ['medicine', 'law']) {
    assert.ok(portalOf(id).ai.limits, id);
    assert.ok(portalOf(id).careful, id);
  }
});

test('the menu uses each portal’s words and leaves out what makes no sense there', () => {
  const labels = (id: string) => menuFor(portalOf(id)).flatMap(({ items }) => items.map(({ label }) => label));
  assert.ok(labels('law').includes('Firms and chambers'));
  assert.ok(labels('management').includes('Companies'));
  assert.equal(titleForPath('/companies/bain', portalOf('law')), 'Firms and chambers');
  for (const portal of EVERY_PORTAL) {
    const shown = menuFor(portal).flatMap(({ items }) => items.map(({ href }) => href));
    for (const href of portal.without) assert.ok(!shown.includes(href), `${portal.id} still shows ${href}`);
    assert.ok(shown.includes('/feed'));
  }
});

test('an id from nowhere gets the general portal', () => {
  assert.equal(portalOf('astrology').id, 'general');
  assert.equal(portalOf(undefined).id, 'general');
  // Names every object has are not portals.
  for (const id of ['constructor', 'toString', '__proto__', '', null, 3]) assert.equal(isPortal(id), false, String(id));
});

test('year, course and batch follow from one another', () => {
  const first = place({ portal: 'medicine', course: 'MBBS', department: '', years: 2, year: 1 }, december);
  // The length of a known course is not up to whoever fills in the form.
  assert.ok(first.years > 4);
  assert.equal(first.batch, `2026-${String(2026 + first.years).slice(-2)}`);
  assert.equal(first.senior, false);
  assert.equal(place({ portal: 'engineering', course: 'B.Tech', department: '', years: 4, year: 9 }, december).year, 4);
  assert.equal(place({ portal: 'general', course: 'Puppetry', department: '', years: 3, year: 3 }, december).senior, true);
  assert.equal(isSenior({ portal: 'law', years: 1, year: 1 }), false);
  assert.equal(isSenior({ portal: 'management', years: 2, year: 2 }), true);
  assert.equal(batchFor(2, 4, new Date('2027-03-01T06:00:00Z')), '2025-29');
  assert.equal(studiesLine({ course: 'BA LLB', year: 3 }), 'BA LLB, third year');
  assert.equal(studiesLine({ year: 1 }), 'First year');
});

test('courses find their field, however a college writes them', () => {
  const cases: Record<string, string> = {
    MBA: 'management', PGDM: 'management', 'B.Tech Computer Science': 'engineering', BTECH: 'engineering', 'B.E. Mechanical': 'engineering', MCA: 'engineering',
    MBBS: 'medicine', 'B.Sc Nursing': 'medicine', 'B. Pharm': 'medicine', 'BA LL.B (Hons)': 'law', LLM: 'law', 'B.Com (Hons)': 'arts', 'M.A. History': 'arts', 'B.Sc Physics': 'arts', '': 'general', 'Hotel Operations': 'general',
  };
  for (const [name, portal] of Object.entries(cases)) assert.equal(portalForCourse(name), portal, name);
});

test('people go up a year each July, and stop at the last', () => {
  const member = { role: 'student', batch: '2025-29', portal: 'engineering', years: 4, year: 2 } as const;
  assert.equal(yearNow('2025-29', december), 2);
  assert.equal(yearNow('Staff', december), null);
  assert.equal(movedUp(member, december), null);
  assert.deepEqual(movedUp(member, july), { year: 3, senior: true, role: 'mentor' });
  assert.deepEqual(movedUp({ ...member, batch: '2026-30', year: 1 }, july), { year: 2, senior: false });
  assert.equal(movedUp({ ...member, batch: '2019-23', year: 4 }, july), null);
  // Nobody is put back, and alumni and staff are left alone.
  assert.equal(movedUp({ ...member, year: 4 }, december), null);
  for (const role of ['alumni', 'admin', 'moderator'] as const) assert.equal(movedUp({ ...member, role }, july), null);
});

test('staff get a menu for running the place, and students one for studying there', () => {
  const pagesOf = (viewer: Looker) => NAV_GROUPS.flatMap(({ items }) => items).filter((item) => canSee(item, viewer)).map(({ href }) => href);
  const [student, office, admin, moderator] = [
    { canModerate: false, isStaff: false, canAsk: true }, { canModerate: false, isStaff: true }, { canModerate: true, isStaff: true, isAdmin: true }, { canModerate: true, isStaff: false },
  ];
  for (const href of ['/today', '/path', '/pipeline', '/cards', '/tasks', '/leaderboard']) {
    assert.ok(pagesOf(student).includes(href) && pagesOf(moderator).includes(href), href);
    assert.ok(!pagesOf(office).includes(href) && !pagesOf(admin).includes(href), href);
  }
  assert.ok(!pagesOf(student).some((href) => ['/campus', '/moderation', '/admin', '/platform'].includes(href)));
  assert.deepEqual(pagesOf(office).filter((href) => ['/campus', '/moderation', '/admin'].includes(href)), ['/campus']);
  // What someone looks after is near the top, and not under thirty other things.
  assert.ok(pagesOf(admin).indexOf('/admin') < 7);

  for (const viewer of [student, office, admin]) {
    const tabs = tabsFor(viewer);
    assert.equal(tabs.length, 5);
    for (const { href } of tabs) assert.ok(href === null || pagesOf(viewer).includes(href), String(href));
  }
  const lit = (viewer: Looker, path: string) => tabAt(tabsFor(viewer), path)?.label;
  assert.deepEqual([lit(admin, '/moderation'), lit(admin, '/admin'), lit(admin, '/season'), lit(admin, '/profile')], ['Admin', 'Admin', 'Season', undefined]);
  assert.deepEqual([lit(office, '/campus'), lit(student, '/cards'), lit(student, '/season'), lit(student, '/tasks'), lit(student, '/path'), lit(student, '/rooms')], ['Report', 'Home', 'Pipeline', 'Today', 'Home', undefined]);
});
