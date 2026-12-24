import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seasonPhase } from '@/lib/season/phase';
import { buildPlan, PLAN_LENGTH, type PlanFacts } from '@/lib/season/plan';
import { zonedTime } from '@campus/core/time';

const ist = (month: number, day: number, hour = 0, minute = 0) => zonedTime({ year: 2026, month, day, hour, minute });
const season = { startsAt: ist(11, 10), endsAt: ist(11, 17, 23, 59) };

test('season: off, counting down, live, then off again, by campus calendar day', () => {
  assert.deepEqual(seasonPhase(null, ist(11, 1)), { state: 'off' });
  assert.deepEqual(seasonPhase(season, ist(8, 1)), { state: 'off' });
  assert.deepEqual(seasonPhase(season, ist(11, 9, 23, 59)), { state: 'countdown', days: 1 });
  assert.deepEqual(seasonPhase(season, ist(11, 10, 0, 1)), { state: 'live', day: 1, daysLeft: 7 });
  assert.deepEqual(seasonPhase(season, ist(11, 17, 22)), { state: 'live', day: 8, daysLeft: 0 });
  assert.deepEqual(seasonPhase(season, ist(11, 18, 0, 1)), { state: 'off' });
});

const now = ist(11, 9, 9);
const quiet: PlanFacts = {
  now,
  rounds: [],
  visits: [],
  tracking: new Set(['bain', 'bcg', 'kearney']),
  closed: new Set(),
  mockBooked: true,
  openMockSlots: 0,
  practiceJoined: true,
  practicesOpen: 0,
  cardsDue: 0,
  aiAvailable: false,
  contacts: [],
};
const ids = (facts: Partial<PlanFacts>) => buildPlan({ ...quiet, ...facts }).map((item) => item.id);
const round = { company: 'Bain', companyKey: 'bain', type: 'case' as const, pending: true, questionsLogged: 0 };
const visit = { company: 'Bain', companyKey: 'bain', kind: 'talk' as const, startsAt: ist(11, 9, 18), venue: '' };

test('plan: a quiet day is empty, and each rule speaks only when it applies', () => {
  assert.deepEqual(ids({}), []);
  assert.deepEqual(ids({ rounds: [{ ...round, scheduledAt: ist(11, 10, 10) }] }), ['round:bain:case']);
  assert.deepEqual(ids({ rounds: [{ ...round, scheduledAt: ist(11, 20) }] }), []);
  assert.deepEqual(ids({ rounds: [{ ...round, scheduledAt: ist(11, 8) }] }), ['debrief:bain:case']);
  assert.deepEqual(ids({ rounds: [{ ...round, scheduledAt: ist(11, 8), questionsLogged: 2 }] }), []);
  assert.deepEqual(ids({ visits: [visit] }), [`visit:bain:${visit.startsAt.getTime()}`]);
  assert.deepEqual(ids({ mockBooked: false, openMockSlots: 3 }), ['book_mock']);
  assert.deepEqual(ids({ aiAvailable: true }), ['practise_with_ai']);
  assert.deepEqual(ids({ tracking: new Set(['bain']) }), ['track_companies']);
  assert.deepEqual(ids({ contacts: [{ name: 'A', company: 'Bain', lastContactedAt: ist(10, 1) }] }), ['follow_up']);
  assert.deepEqual(ids({ contacts: [{ name: 'A', company: 'Bain', lastContactedAt: ist(11, 1) }] }), []);
});

test('plan: an unknown visitor is a decision, but one already closed is not', () => {
  const stranger = { ...visit, company: 'ITC', companyKey: 'itc' };
  assert.deepEqual(ids({ visits: [stranger] }), ['decide:itc']);
  assert.deepEqual(ids({ visits: [stranger], closed: new Set(['itc']) }), []);
});

test('plan: urgent things come first, and the list stays short', () => {
  const plan = buildPlan({
    ...quiet,
    rounds: [
      { ...round, scheduledAt: ist(11, 10, 10) },
      { ...round, company: 'BCG', companyKey: 'bcg', scheduledAt: ist(11, 9, 15) },
    ],
    visits: [visit, { ...visit, company: 'ITC', companyKey: 'itc' }],
    mockBooked: false,
    openMockSlots: 2,
    aiAvailable: true,
    tracking: new Set(['bain', 'bcg']),
  });
  assert.equal(plan.length, PLAN_LENGTH);
  assert.equal(plan[0].id, 'round:bcg:case', 'soonest round first');
  assert.deepEqual(plan.map((item) => item.urgent), [true, true, true, false]);
});
