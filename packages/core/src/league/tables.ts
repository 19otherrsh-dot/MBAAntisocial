import { Types } from 'mongoose';
import { chunksOf, inParallel } from '../batches';
import type { Chore } from '../jobs/chores';
import LeagueTable, { type ILeagueTable } from '../models/LeagueTable';
import User from '../models/User';
import WeekScore, { type IWeekScore } from '../models/WeekScore';
import { DAY_MS, startOfWeek } from '../time';
import { climbing, falling, moveOf, placesOf, TABLE_SIZE, type Move } from './tiers';
import { weekOf } from './weeks';

type Id = Types.ObjectId | string;

/** Everyone at a table who still wants to be on the board, and is in good standing at its college. Best first. */
const sittingAt = ({ _id, campus }: Pick<ILeagueTable, '_id' | 'campus'>) => WeekScore.find({ table: _id, listed: true, campuses: campus, xp: { $gt: 0 } }).sort({ xp: -1, _id: 1 }).limit(TABLE_SIZE).lean<IWeekScore[]>();

/**
 * Moves a finished table's people up or down. What it writes depends only on
 * the table, so done twice, or by two servers at once, it comes out the same.
 */
export async function settleTable(id: Id): Promise<void> {
  const table = await LeagueTable.findOne({ _id: id, week: { $lt: weekOf() }, settledAt: { $exists: false } }).lean();
  if (!table) return;
  const people = await sittingAt(table);
  const places = placesOf(people.map(({ xp }) => xp));
  const moves = people.map(({ xp }, index) => moveOf({ place: places[index], people: people.length, xp, tier: table.tier }));
  if (people.length > 0) {
    await User.bulkWrite(people.map(({ user }, index) => ({ updateOne: { filter: { _id: user }, update: { $set: { leagueTier: table.tier + moves[index] } } } })));
    await WeekScore.bulkWrite(people.map(({ _id }, index) => ({ updateOne: { filter: { _id }, update: { $set: { place: places[index], moved: moves[index] } } } })));
  }
  await LeagueTable.updateOne({ _id: table._id }, { $set: { settledAt: new Date() } });
}

/** Gives someone a seat for the week, on the rung they have got to by then. */
export async function takeSeat(user: Id, week: string): Promise<void> {
  const score = await WeekScore.findOne({ user, week }).select('listed table campuses').lean();
  if (!score?.listed || score.table || score.campuses.length === 0) return;
  // Last time's table decides which rung that is. The nightly job may not have got to it.
  const last = await WeekScore.findOne({ user, week: { $lt: week }, table: { $exists: true } }).sort({ week: -1 }).select('table moved').lean();
  if (last && last.moved === undefined) await settleTable(last.table!);
  const tier = (await User.findById(user).select('leagueTier').lean())?.leagueTier ?? 0;
  const table = await LeagueTable.findOneAndUpdate(
    { week, campus: score.campuses[0], tier, count: { $lt: TABLE_SIZE } }, { $inc: { count: 1 } }, { sort: { count: -1 }, upsert: true, returnDocument: 'after' }
  ).lean();
  const { modifiedCount } = await WeekScore.updateOne({ _id: score._id, table: { $exists: false } }, { $set: { table: table!._id, tier } });
  // Seated twice at once: the second chair goes back.
  if (!modifiedCount) await LeagueTable.updateOne({ _id: table!._id }, { $inc: { count: -1 } });
}

export interface LeagueStanding {
  /** The college whose table it is. Empty until they have one. */
  campus: string;
  tier: number;
  /** When this week is over. */
  endsAt: Date;
  /** Null until they earn something this week: only then are they given a table. */
  table: { rows: Array<{ user: string; xp: number; place: number }>; climb: number; fall: number } | null;
}

/** Where someone is this week. Null for someone who did not ask to be on the board. */
export async function leagueOf(user: Id): Promise<LeagueStanding | null> {
  const week = weekOf();
  const find = () => WeekScore.findOne({ user, week }).lean<IWeekScore>();
  const [person, found] = await Promise.all([User.findById(user).select('leaderboardOptIn leagueTier').lean(), find()]);
  if (!person?.leaderboardOptIn) return null;
  // Earned something and has no seat: someone who was already playing when tables came in.
  const score = found && found.xp > 0 && !found.table ? (await takeSeat(user, week), await find()) : found;
  const endsAt = new Date(startOfWeek().getTime() + 7 * DAY_MS);
  const table = score?.table && score.listed && score.xp > 0 ? await LeagueTable.findById(score.table).select('campus').lean() : null;
  if (!score || !table) return { campus: '', tier: person.leagueTier ?? 0, endsAt, table: null };
  const people = await sittingAt(table);
  const places = placesOf(people.map(({ xp }) => xp));
  const tier = score.tier ?? 0;
  return { campus: table.campus, tier, endsAt, table: { rows: people.map((row, index) => ({ user: String(row.user), xp: row.xp, place: places[index] })), climb: climbing(people.length), fall: falling(people.length, tier) } };
}

export interface LeagueResult { week: string; place: number; moved: Move; tier: number }
/** How last week ended for someone. Null if they were at no table. */
export async function lastResult(user: Id): Promise<LeagueResult | null> {
  const week = weekOf(new Date(startOfWeek().getTime() - DAY_MS));
  const find = () => WeekScore.findOne({ user, week, table: { $exists: true } }).select('table tier place moved').lean<IWeekScore>();
  let score = await find();
  if (score && score.moved === undefined) { await settleTable(score.table!); score = await find(); }
  return score?.place ? { week, place: score.place, moved: score.moved ?? 0, tier: (score.tier ?? 0) + (score.moved ?? 0) } : null;
}

/** Settles whatever last week left, for those who have not been back yet. */
export const SETTLE_LEAGUE: Chore = {
  name: 'settle_league',
  async run() {
    const over = LeagueTable.find({ week: { $lt: weekOf() }, settledAt: { $exists: false } }).select('_id').lean().cursor();
    for await (const tables of chunksOf(over)) await inParallel(tables, 5, ({ _id }) => settleTable(_id));
  },
};
