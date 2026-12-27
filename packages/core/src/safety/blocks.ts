import type { Types } from 'mongoose';
import { ApiError } from '../api/errors';
import { sharedCampuses } from '../membership/access';
import Block from '../models/Block';
import User from '../models/User';
import Post from '../models/Post';
import { PostReply } from '../models/Discussion';

/**
 * Blocking. Only the person who did it is told about it, and it works both
 * ways: neither sees or can reach the other. Whoever is blocked is given the
 * same answer as if the thing were simply not there, so they cannot find out.
 *
 * The people who run a college can still reach its members, or a block would
 * also stop them from helping.
 */

/** Far more than anyone needs, and few enough to look through on every page. */
const MOST = 500;

/** Everyone there is a block between, whoever made it. */
export async function apartFrom(id: string): Promise<Types.ObjectId[]> {
  const rows = await Block.find({ $or: [{ by: id }, { who: id }] }).select('by who').lean();
  return rows.map(({ by, who }) => (String(by) === id ? who : by));
}

/**
 * Leaves out what these people wrote. Said in a way no index can serve, on
 * purpose: given the chance, the database goes through everything in order of
 * author to skip a handful of them, rather than reading the newest first.
 */
export const notBy = (people: readonly unknown[]) => (people.length ? { $expr: { $not: [{ $in: ['$author', people] }] } } : {});

export const areApart = async (one: string, other: string): Promise<boolean> =>
  Boolean(await Block.exists({ $or: [{ by: one, who: other }, { by: other, who: one }] }));

export async function blockPerson(by: string, who: string): Promise<void> {
  if (by === who) throw ApiError.badRequest('That is you.');
  const [me, them] = await Promise.all([by, who].map((id) => User.findById(id).select('campus batch portal course department years year senior role memberships').lean()));
  // The same answer for someone out of sight at another college as for nobody at all.
  if (!me || !them || (sharedCampuses(me, them).length === 0 && !(await wroteForEveryone(who)))) throw ApiError.notFound('That person could not be found.');
  if ((await Block.countDocuments({ by })) >= MOST) throw ApiError.conflict(`You can block ${MOST} people at most.`);
  await Block.updateOne({ by, who }, { $setOnInsert: { by, who } }, { upsert: true });
}

/** Someone at another college whose words people here may have read. */
const wroteForEveryone = async (who: string): Promise<boolean> =>
  Boolean((await Post.exists({ author: who, audience: 'everyone' })) ?? (await PostReply.exists({ author: who, everyone: true })));

export async function unblockPerson(by: string, who: string): Promise<void> {
  await Block.deleteOne({ by, who });
}

/** Whom someone has blocked themselves. Never who blocked them. */
export async function blockedBy(by: string) {
  const rows = await Block.find({ by }).sort({ createdAt: -1 }).limit(MOST).lean();
  const people = await User.find({ _id: { $in: rows.map((row) => row.who) } }).select('name').lean();
  const names = new Map(people.map((person) => [String(person._id), person.name]));
  return rows.flatMap(({ who, createdAt }) => {
    const name = names.get(String(who));
    return name ? [{ id: String(who), name, since: createdAt }] : [];
  });
}
export type Blocked = Awaited<ReturnType<typeof blockedBy>>[number];
