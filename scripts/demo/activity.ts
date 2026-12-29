import { Types } from 'mongoose';
import { pathFor } from '../../apps/student/src/lib/game/path';
import { stableId } from '../../apps/student/src/lib/game/ids';
import { POINT_RULES, type PointAction } from '@campus/core/constants';
import { climbing, moveOf, placesOf, TABLE_SIZE } from '@campus/core/league/tiers';
import { weekOf } from '@campus/core/league/weeks';
import LeagueTable from '@campus/core/models/LeagueTable';
import LedgerEntry from '@campus/core/models/LedgerEntry';
import User from '@campus/core/models/User';
import WeekScore from '@campus/core/models/WeekScore';
import { dayKey, startOfWeek } from '@campus/core/time';
import { insert } from '../bulk';
import { ago, Chance, DAY, DEMO, HOUR } from './made-up';
import { NIKHIL, type Student } from './people';

/** What people do on a day they come, and how likely each is. Lessons and checking in are most of it, as they would be. */
const DAILY: ReadonlyArray<[PointAction, likely: number]> = [
  ['daily_check_in', 1], ['lesson_done', 0.62], ['lesson_done', 0.3], ['lesson_perfect', 0.22], ['task_completed', 0.42], ['quest_reward', 0.3], ['reaction_given', 0.34], ['cards_reviewed', 0.2], ['comment_posted', 0.14],
  ['round_logged', 0.13], ['post_created', 0.07], ['question_contributed', 0.05], ['resource_shared', 0.03], ['comp_saved', 0.06], ['ai_answer', 0.12],
];
const QUEST_XP = 10;
/** Milestones Nikhil has been paid for. The one for his first mock is waiting, to be collected in front of whoever is watching. */
const CLAIMED = ['s_lesson', 's_profile', 's_track', 's_streak3', 's_closer', 's_intel', 's_share', 's_streak7', 's_lessons', 's_level5'];

/** Weeks of use, from which points, streaks and the engagement figures all follow. */
export async function addActivity(students: readonly Student[]): Promise<void> {
  const chance = new Chance(23);
  const rows: object[] = [];
  const updates = students.map((student) => {
    const earned = { points: 0, karma: 0 };
    const since = Math.floor((Date.now() - student.joinedAt.getTime()) / DAY);
    // A few come most days, most come some days, and some never took to it.
    const likely = student.keen < 0.24 ? 0.015 : student.keen ** 1.6 * 0.5;
    let last = student.joinedAt;
    for (let back = Math.min(since, 84); back >= 0; back -= 1) {
      // The last few days of someone keen are a streak.
      if (!(back > 0 && back <= 9 && student.keen > 0.84) && !chance.yes(likely)) continue;
      const when = new Date(Math.min(Date.now() - 60_000, ago(back).getTime() - chance.between(0, 5) * HOUR));
      if (when < student.joinedAt) continue;
      // Nikhil has not opened it yet today, so his day starts at nothing and can be filled in front of whoever is watching.
      if (student.email === NIKHIL.email && dayKey(when) === dayKey()) continue;
      last = when;
      for (const [action, share] of DAILY) {
        if (!chance.yes(share)) continue;
        const { points, track } = POINT_RULES[action];
        const amount = points || QUEST_XP;
        earned[track] += amount;
        rows.push({ user: student._id, action, track, amount, entityType: 'demo', entity: new Types.ObjectId(), day: dayKey(when), createdAt: when });
      }
    }
    if (student.email === NIKHIL.email) for (const { key, xp } of pathFor(false).filter((step) => CLAIMED.includes(step.key))) {
      earned.points += xp;
      rows.push({ user: student._id, action: 'path_reward', track: 'points', amount: xp, entityType: 'demo', entity: stableId(`path:${String(student._id)}:${key}`), day: dayKey(ago(20)), createdAt: ago(20) });
    }
    const streak = student.keen > 0.84 ? Math.min(since, 9) + chance.between(0, 12) : student.keen > 0.6 ? chance.between(0, 4) : 0;
    return { updateOne: { filter: { _id: student._id }, update: { $set: { ...earned, streak, longestStreak: streak + chance.between(0, 6), lastCheckInAt: last } } } };
  });
  await insert(LedgerEntry, rows);
  await User.bulkWrite(updates);
  await addLeague(students);
}

/** Nikhil went up last week, and is in reach of going up again: the most there is to see in one table. */
async function addLeague(students: readonly Student[]): Promise<void> {
  const chance = new Chance(31);
  const nikhil = students.find(({ email }) => email === NIKHIL.email)!;
  const listed = (await User.find({ _id: { $in: students.map(({ _id }) => _id) }, leaderboardOptIn: true }).select('leagueTier').lean()).map(({ _id, leagueTier }) => ({ _id, tier: leagueTier ?? 0, keen: students.find((student) => student._id.equals(_id))!.keen }));
  await seat(weekOf(), listed.map(({ _id, tier, keen }) => ({ user: _id, tier: _id.equals(nikhil._id) ? 1 : tier, xp: 15 + Math.round(keen * 150 + chance.next() * 90) })), nikhil._id, 5);
  const lastWeek = weekOf(new Date(startOfWeek().getTime() - DAY));
  await seat(lastWeek, listed.map(({ _id, tier, keen }) => ({ user: _id, tier: _id.equals(nikhil._id) ? 0 : tier, xp: 20 + Math.round(keen * 190 + chance.next() * 80) })), nikhil._id, 3);
  // He is told so when he first opens the app. For everyone else it would only be in the way.
  await User.updateMany({ _id: { $in: listed.map(({ _id }) => _id), $ne: nikhil._id } }, { $set: { 'celebrated.leagueWeek': lastWeek } });
  await User.updateOne({ _id: nikhil._id }, { $set: { leagueTier: 1 } });
}

interface Player { user: Types.ObjectId; tier: number; xp: number }
/** Puts a week's players at tables of thirty, with one of them at a chosen place. A week that is over is settled. */
async function seat(week: string, players: readonly Player[], who: Types.ObjectId, place: number): Promise<void> {
  const isOver = week < weekOf();
  const tables: object[] = [];
  const scores: object[] = [];
  for (const tier of [...new Set(players.map((player) => player.tier))]) {
    const here = players.filter((player) => player.tier === tier);
    here.sort((a, b) => Number(b.user.equals(who)) - Number(a.user.equals(who)));
    for (let from = 0; from < here.length; from += TABLE_SIZE) {
      const people = here.slice(from, from + TABLE_SIZE).map((player) => ({ ...player }));
      const others = people.filter(({ user }) => !user.equals(who)).map(({ xp }) => xp).sort((a, b) => b - a);
      // Clear of those on either side, so that it is his place alone.
      if (people.some(({ user }) => user.equals(who))) for (const player of people) player.xp = player.user.equals(who) ? others[place - 1] + 4 : player.xp > others[place - 1] ? player.xp + 9 : player.xp;
      people.sort((a, b) => b.xp - a.xp);
      const places = placesOf(people.map(({ xp }) => xp));
      const table = new Types.ObjectId();
      tables.push({ _id: table, week, campus: DEMO, tier, count: people.length, ...(isOver ? { settledAt: new Date() } : {}) });
      scores.push(...people.map(({ user, xp }, index) => ({
        user, week, xp, campuses: [DEMO], listed: true, table, tier, ...(isOver ? { place: places[index], moved: moveOf({ place: places[index], people: people.length, xp, tier }) } : {}),
      })));
    }
  }
  if (place > climbing(TABLE_SIZE)) throw new Error('That place does not go up.');
  await insert(LeagueTable, tables);
  await insert(WeekScore, scores);
}
