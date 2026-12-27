import type { Types } from 'mongoose';
import { REACTION_KINDS, type ReactionKind } from '../constants';
import { PostReaction, PostReply, type IPostReply } from '../models/Discussion';
import Post, { type IPost } from '../models/Post';
import { notBy } from '../safety/blocks';

type Id = Types.ObjectId | string;

/** Anyone may read these: not taken down, and not put aside. */
export const STANDING = { hiddenAt: { $exists: false }, heldAt: { $exists: false } };
/** Replies shown at a time. */
export const REPLIES_AT_ONCE = 20;

/** Adds a reaction, or takes it back. Gives whether it is now there. Two taps at once count once. */
export async function toggleReaction(post: Id, user: string, kind: ReactionKind): Promise<{ active: boolean; count: number }> {
  const taken = await PostReaction.deleteOne({ post, user, kind });
  let change = taken.deletedCount ? -1 : 0;
  if (!taken.deletedCount) {
    const added = await PostReaction.updateOne({ post, user, kind }, { $setOnInsert: { post, user, kind } }, { upsert: true }).catch((error: { code?: number }) => {
      if (error.code === 11000) return { upsertedCount: 0 };
      throw error;
    });
    change = added.upsertedCount ? 1 : 0;
  }
  const field = `reactionCounts.${kind}`;
  const after = await Post.findByIdAndUpdate(post, { $inc: { [field]: change } }, { returnDocument: 'after' }).select('reactionCounts').lean();
  return { active: change > 0, count: countsOf(after)[kind] };
}

/** Counts of each kind, whether or not any were ever given. */
export function countsOf(post: Pick<IPost, 'reactionCounts'> | null | undefined): Record<ReactionKind, number> {
  const kept = (post?.reactionCounts ?? {}) as Partial<Record<ReactionKind, number>>;
  return Object.fromEntries(REACTION_KINDS.map((kind) => [kind, Math.max(0, kept[kind] ?? 0)])) as Record<ReactionKind, number>;
}

/** Which reactions one person gave to each of a page of posts. */
export async function reactionsBy(user: string, posts: Id[]): Promise<(post: unknown) => Record<ReactionKind, boolean>> {
  const given = new Set((await PostReaction.find({ post: { $in: posts }, user }).select('post kind -_id').lean()).map(({ post, kind }) => `${String(post)}:${kind}`));
  return (post) => Object.fromEntries(REACTION_KINDS.map((kind) => [kind, given.has(`${String(post)}:${kind}`)])) as Record<ReactionKind, boolean>;
}

/** Oldest first, as a conversation reads. `after` is the time of the last one already shown. */
export async function repliesTo(post: Id, { apart = [], after }: { apart?: readonly Id[]; after?: Date } = {}, authorFields = 'name image'): Promise<{ replies: IPostReply[]; more: boolean }> {
  const rows = await PostReply.find({ post, ...STANDING, ...notBy(apart), ...(after ? { createdAt: { $gt: after } } : {}) })
    .sort({ createdAt: 1 }).limit(REPLIES_AT_ONCE + 1).populate('author', authorFields).lean<IPostReply[]>();
  return { replies: rows.slice(0, REPLIES_AT_ONCE), more: rows.length > REPLIES_AT_ONCE };
}

/** For each of a page of posts, what the one who asked said had answered it. */
export async function answersTo(posts: Id[], apart: readonly Id[], authorFields: string): Promise<Map<string, IPostReply>> {
  const rows = await PostReply.find({ post: { $in: posts }, markedUseful: true, ...STANDING, ...notBy(apart) }).sort({ createdAt: -1 }).limit(100).populate('author', authorFields).lean<IPostReply[]>();
  return new Map(rows.map((row) => [String(row.post), row]));
}

/** How many replies on each post are from people there is a block between, so the number shown matches what is. */
export async function repliesFrom(people: readonly Types.ObjectId[], posts: Types.ObjectId[]): Promise<Map<string, number>> {
  if (people.length === 0) return new Map();
  const rows = await PostReply.aggregate<{ _id: Types.ObjectId; n: number }>([
    { $match: { post: { $in: posts }, author: { $in: [...people] }, ...STANDING } }, { $group: { _id: '$post', n: { $sum: 1 } } },
  ]);
  return new Map(rows.map(({ _id, n }) => [String(_id), n]));
}

export async function addReply(post: Pick<IPost, '_id' | 'campus' | 'audience'>, author: string, content: string): Promise<IPostReply> {
  const reply = await PostReply.create({ post: post._id, campus: post.campus, everyone: post.audience === 'everyone', author, content });
  await Post.updateOne({ _id: post._id }, { $inc: { commentCount: 1 } });
  return reply.toObject();
}

/** After replies were taken down, put aside or removed. */
export async function recount(post: Id): Promise<void> {
  await Post.updateOne({ _id: post }, { $set: { commentCount: await PostReply.countDocuments({ post, ...STANDING }) } });
}

/** A post, and everything under it. */
export async function deletePosts(posts: Id[]): Promise<void> {
  await Promise.all([PostReply.deleteMany({ post: { $in: posts } }), PostReaction.deleteMany({ post: { $in: posts } }), Post.deleteMany({ _id: { $in: posts } })]);
}
