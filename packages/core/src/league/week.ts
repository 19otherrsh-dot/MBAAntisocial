import type { Types } from 'mongoose';
import { membershipsOf } from '../membership/access';
import User from '../models/User';
import WeekScore, { type IWeekScore } from '../models/WeekScore';
import { dayKey, startOfWeek } from '../time';

/** The weekly league. It begins again every Monday, so a newcomer can top it. */
type Id = Types.ObjectId | string;
export const weekOf = (date: Date = new Date()): string => dayKey(startOfWeek(date));

/** Where someone may be shown, and whether they want to be. */
async function placeOf(user: Id): Promise<Pick<IWeekScore, 'campuses' | 'listed'> | null> {
  const person = await User.findById(user).select('campus batch year role memberships suspendedAt leaderboardOptIn').lean();
  return person && { campuses: membershipsOf(person).filter(({ suspendedAt }) => !suspendedAt).map(({ campus }) => campus), listed: Boolean(person.leaderboardOptIn) };
}

/** Counts what someone earned, or lost again, towards the week it was earned in. */
export async function addToWeek(user: Id, xp: number, at: Date = new Date()): Promise<void> {
  if (xp === 0) return;
  const week = weekOf(at);
  const added = await WeekScore.updateOne({ user, week }, { $inc: { xp } });
  if (added.matchedCount > 0) return;
  const place = await placeOf(user);
  if (!place) return;
  const first = () => WeekScore.updateOne({ user, week }, { $inc: { xp }, $setOnInsert: place }, { upsert: true });
  // Two at once can both find nothing there. The second then adds to what the first made.
  await first().catch((error: { code?: number }) => {
    if (error.code !== 11000) throw error;
    return first();
  });
}

/** After someone joins or leaves the board, a college, or good standing. */
export async function refreshPlace(user: Id): Promise<void> {
  const place = await placeOf(user);
  if (place) await WeekScore.updateOne({ user, week: weekOf() }, { $set: place });
}

/** Ranks past this are not worked out: "1,000+" says enough. */
export const RANKS = 1_000;

export async function weekBoard(campus: string | null, viewer: string, size = 25) {
  const board = { week: weekOf(), listed: true, ...(campus ? { campuses: campus } : {}), xp: { $gt: 0 } };
  const [top, mine] = await Promise.all([
    WeekScore.find(board).sort({ xp: -1 }).limit(size).lean(),
    WeekScore.findOne({ user: viewer, week: board.week }).lean(),
  ]);
  if (!mine?.listed || mine.xp <= 0) return { top, rank: null, xp: mine?.xp ?? 0, gapToNext: null };
  const ahead = { ...board, xp: { $gt: mine.xp } };
  const [before, next] = await Promise.all([WeekScore.countDocuments(ahead, { limit: RANKS }), WeekScore.findOne(ahead).sort({ xp: 1 }).select('xp').lean()]);
  // How far behind the person one place ahead, for "12 XP to pass Priya".
  return { top, rank: before + 1, xp: mine.xp, gapToNext: next ? next.xp - mine.xp + 1 : null };
}
