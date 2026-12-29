import type { Types } from 'mongoose';
import { membershipsOf } from '../membership/access';
import User from '../models/User';
import WeekScore, { type IWeekScore } from '../models/WeekScore';
import { takeSeat } from './tables';
import { weekOf } from './weeks';

/** The weekly league. It begins again every Monday, so a newcomer can top it. */
type Id = Types.ObjectId | string;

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
  // Something taken back from an old week does not seat anyone there now.
  if (place.listed && week === weekOf()) await takeSeat(user, week);
}

/** After someone joins or leaves the board, a college, or good standing. */
export async function refreshPlace(user: Id): Promise<void> {
  const place = await placeOf(user);
  if (!place) return;
  await WeekScore.updateOne({ user, week: weekOf() }, { $set: place });
  if (place.listed) await takeSeat(user, weekOf());
}
