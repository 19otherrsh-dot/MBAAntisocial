/** The weekly league, over several weeks, against a real database. */
import assert from 'node:assert/strict';
import { Types } from 'mongoose';
import { DAY_MS, startOfWeek } from '@campus/core/time';
import { isolatedDatabase, it } from '@campus/core/testing/db';

const load = async () => ({
  User: (await import('@campus/core/models/User')).default,
  WeekScore: (await import('@campus/core/models/WeekScore')).default,
  LeagueTable: (await import('@campus/core/models/LeagueTable')).default,
  week: await import('@campus/core/league/week'),
  weeks: await import('@campus/core/league/weeks'),
  tables: await import('@campus/core/league/tables'),
  membership: await import('@campus/core/membership/service'),
  game: await import('@/lib/gamification'),
  state: await import('@/lib/game/state'),
});
let lib: Awaited<ReturnType<typeof load>>;
isolatedDatabase('league', async () => { lib = await load(); });

let seq = 0;
async function person(campus: string, listed = true): Promise<string> {
  seq += 1;
  const standing = { campus, batch: '2025-27', portal: 'management' as const, course: '', department: '', years: 2, year: 1, senior: false, role: 'student' as const };
  return String((await lib.User.create({ name: `Player ${seq}`, email: `player${seq}@x.edu`, ...standing, leaderboardOptIn: listed, memberships: [{ ...standing, joinedAt: new Date() }] }))._id);
}
const boardOf = async (who: string) => (await lib.tables.leagueOf(who))?.table?.rows.map(({ user, xp, place }) => [user, xp, place]) ?? null;
/** Turns the calendar on a week: what is under way becomes last week's. */
async function aWeekLater() {
  const [now, before] = [lib.weeks.weekOf(), lib.weeks.weekOf(new Date(startOfWeek().getTime() - DAY_MS))];
  await lib.WeekScore.deleteMany({ week: before });
  await lib.LeagueTable.deleteMany({ week: before });
  await Promise.all([lib.WeekScore.updateMany({ week: now }, { $set: { week: before } }), lib.LeagueTable.updateMany({ week: now }, { $set: { week: before } })]);
}

it('the league adds up as it goes, and follows who wants to be in it', async () => {
  const campus = 'League';
  const [first, second, hidden] = [await person(campus), await person(campus), await person(campus, false)];
  const { addToWeek, refreshPlace } = lib.week;
  await Promise.all([addToWeek(first, 30), addToWeek(first, 20), addToWeek(second, 40), addToWeek(hidden, 500)]);
  assert.deepEqual(await boardOf(second), [[first, 50, 1], [second, 40, 2]]);
  assert.equal(await lib.tables.leagueOf(hidden), null);
  // Somebody at another college is at another table.
  const elsewhere = await person('Another');
  await addToWeek(elsewhere, 90);
  assert.deepEqual(await boardOf(elsewhere), [[elsewhere, 90, 1]]);

  // Joining in the middle of the week brings what was earned along. Leaving, or being suspended, takes it away.
  await lib.User.updateOne({ _id: hidden }, { $set: { leaderboardOptIn: true } });
  await refreshPlace(hidden);
  assert.deepEqual((await boardOf(second))?.map(([user]) => user), [hidden, first, second]);
  await lib.membership.changeMembership(hidden, campus, { suspendedAt: new Date() });
  assert.equal((await boardOf(second))?.length, 2);

  // What is earned through the game lands there too, and leaves again when it is taken back.
  const entity = new Types.ObjectId();
  const { amount } = await lib.game.award(second, 'resource_shared', { entityType: 'resource', entity });
  assert.equal((await boardOf(second))![0][1], 40 + amount);
  await lib.game.revoke(second, 'resource_shared', entity);
  assert.equal((await boardOf(second))![1][1], 40);
});

it('the best go up when the week is over, once, whoever settles it and however often', async () => {
  const people = await Promise.all(Array.from({ length: 6 }, () => person('Climb')));
  for (const [index, who] of people.entries()) await lib.week.addToWeek(who, 100 - index * 10);
  // Not before the week is over.
  const [table] = await lib.LeagueTable.find({ campus: 'Climb' }).lean();
  await lib.tables.settleTable(table._id);
  assert.equal(await lib.User.countDocuments({ leagueTier: { $gt: 0 } }), 0);

  await aWeekLater();
  await Promise.all([lib.tables.settleTable(table._id), lib.tables.settleTable(table._id), lib.tables.lastResult(people[0])]);
  const rungs = async () => Promise.all(people.map(async (who) => (await lib.User.findById(who).lean())!.leagueTier));
  assert.deepEqual(await rungs(), [1, 1, 0, 0, 0, 0]);
  const { moved, place, tier } = (await lib.tables.lastResult(people[1]))!;
  assert.deepEqual([moved, place, tier], [1, 2, 1]);

  // The new week starts at the new rung, away from those who stayed.
  for (const who of people) await lib.week.addToWeek(who, 60);
  assert.deepEqual([(await boardOf(people[0]))!.length, (await boardOf(people[5]))!.length], [2, 4]);
  assert.equal((await lib.tables.leagueOf(people[0]))!.tier, 1);
});

it('someone away for a week keeps their rung, and a settled week is told once', async () => {
  const [who, other] = [await person('Away'), await person('Away')];
  await lib.week.addToWeek(who, 80);
  await lib.week.addToWeek(other, 10);
  await aWeekLater();
  // Nobody settled it. Coming back does.
  const seen = await lib.state.loadGameState(who, 'Away');
  assert.deepEqual([seen.unseen.league?.moved, seen.unseen.league?.place, seen.unseen.league?.tier], [1, 1, 1]);
  await lib.User.updateOne({ _id: who }, { $set: { 'celebrated.leagueWeek': seen.unseen.league!.week } });
  assert.equal((await lib.state.loadGameState(who, 'Away')).unseen.league, null);

  await aWeekLater();
  await lib.tables.SETTLE_LEAGUE.run();
  await lib.week.addToWeek(who, 20);
  assert.equal((await lib.tables.leagueOf(who))!.tier, 1);
});

it('a table seats thirty, and the next person starts another', async () => {
  const people = await Promise.all(Array.from({ length: 32 }, () => person('Crowd')));
  for (const [index, who] of people.entries()) await lib.week.addToWeek(who, 40 + index);
  const tables = await lib.LeagueTable.find({ campus: 'Crowd' }).sort({ count: -1 }).lean();
  assert.deepEqual(tables.map(({ count }) => count), [30, 2]);
  assert.equal((await boardOf(people[0]))!.length, 30);
  assert.equal((await lib.tables.leagueOf(people[0]))!.table!.climb, 10);
});
