import { Types } from 'mongoose';
import { z } from 'zod';
import { ApiError } from '@campus/core/api/errors';
import { recordAudit } from '@campus/core/audit';
import type { Actor } from '@campus/core/api/handler';
import AlumniPost, { POST_MAX, REPLY_MAX, type IAlumniPost } from '@campus/core/models/AlumniPost';
import AlumniProfile from '@campus/core/models/AlumniProfile';
import Chapter from '@campus/core/models/Chapter';
import User from '@campus/core/models/User';
import { apartFrom } from '@campus/core/safety/blocks';
import type { Member } from '../member';
import { audienceLabel, audiencesOf, mayWriteTo, parseAudience, readableBy, type Reader } from '@campus/core/alumni/audiences';

const PAGE = 20;
const REPLY_LIMIT = 500;
/** Reports from this many people hide a post until staff have looked. */
export const HIDE_AFTER = 3;

export const postSchema = z.object({
  text: z.string().trim().min(1, 'Write something first.').max(POST_MAX),
  link: z.union([z.literal(''), z.url({ protocol: /^https?$/, message: 'Use a link that starts with https://' }).max(2000)]).default(''),
  audience: z.string().max(60),
  /** As the college, not as the person. Alumni office only. */
  official: z.boolean().default(false),
});
export const replySchema = z.object({ text: z.string().trim().min(1, 'Write something first.').max(REPLY_MAX) });

const readerOf = (member: Member): Reader => ({
  gradYear: member.viewer.gradYear,
  chapters: (member.profile?.chapters ?? []).map(String),
  isOffice: Boolean(member.actor.isAlumniOffice),
});
const mine = (member: Member) => new Types.ObjectId(member.actor.id);
/** What someone can read: their groups, less whoever there is a block between. What the college says is for everyone. */
const readable = async (member: Member) => {
  const apart = await apartFrom(member.actor.id);
  return { $and: [readableBy(member.actor.campus, readerOf(member), mine(member)), ...(apart.length ? [{ $or: [{ official: true }, { author: { $nin: apart } }] }] : [])] };
};

async function chapterNames(campus: string): Promise<(id: string) => string> {
  const names = new Map((await Chapter.find({ campus }).select('name').lean()).map(({ _id, name }) => [String(_id), name]));
  return (id) => names.get(id) ?? 'A closed chapter';
}

/** Names and batches for a page of posts. Nothing from a profile that its owner controls. */
async function bylines(campus: string, ids: Types.ObjectId[]) {
  const [users, profiles] = await Promise.all([
    User.find({ _id: { $in: ids } }).select('name image').lean(),
    AlumniProfile.find({ campus, user: { $in: ids } }).select('user gradYear programme listed').lean(),
  ]);
  const profile = new Map(profiles.map((entry) => [String(entry.user), entry]));
  const people = new Map(users.map((user) => [String(user._id), user]));
  return (id: Types.ObjectId) => {
    const own = profile.get(String(id));
    const person = people.get(String(id));
    return {
      id: String(id), name: person?.name ?? 'Someone who has left', image: person?.image || undefined,
      batch: own ? [own.programme, own.gradYear].filter(Boolean).join(', ') : 'Alumni office',
      hasPage: Boolean(own?.listed),
    };
  };
}

/** A post as a page of the feed asks for it: the last few replies, and how many there are of everything. */
type Listed = IAlumniPost & { likeCount?: number; replyCount?: number };
/** Replies that come with a post. The rest are asked for by whoever opens it. */
const REPLIES_SHOWN = 3;

async function present(member: Member, posts: Listed[]) {
  const { id: me, campus, campusName, isAlumniOffice } = member.actor;
  const [apart, chapterName, byline] = await Promise.all([
    apartFrom(me).then((ids) => new Set(ids.map(String))),
    chapterNames(campus),
    bylines(campus, posts.flatMap((post) => [post.author, ...post.replies.map((reply) => reply.author)])),
  ]);
  return posts.map((post) => ({
    id: String(post._id), text: post.text, link: post.link, at: post.createdAt, official: post.official,
    author: post.official ? { id: '', name: campusName ?? campus, batch: 'From the alumni office', image: undefined, hasPage: false } : byline(post.author),
    audience: audienceLabel(post.audience, chapterName),
    likes: post.likeCount ?? post.likes.length, liked: post.likes.some((id) => String(id) === me),
    mine: String(post.author) === me, canRemove: String(post.author) === me || Boolean(post.official && isAlumniOffice),
    replyCount: post.replyCount ?? post.replies.filter((reply) => !apart.has(String(reply.author))).length,
    replies: post.replies.filter((reply) => !apart.has(String(reply.author))).map((reply) => ({
      id: String(reply._id), text: reply.text, at: reply.createdAt, author: byline(reply.author), mine: String(reply.author) === me,
    })),
  }));
}
export type FeedPost = Awaited<ReturnType<typeof present>>[number];

/** Newest first. `before` is the time of the last post already shown. */
export async function readFeed(member: Member, { audience, before }: { audience?: string; before?: Date }) {
  const [where, apart] = await Promise.all([readable(member), apartFrom(member.actor.id)]);
  // Cut down inside the database, so a post with hundreds of replies costs what any other does.
  const standing = { $filter: { input: '$replies', as: 'reply', cond: { $not: [{ $in: ['$$reply.author', apart] }] } } };
  const rows = await AlumniPost.aggregate<Listed>([
    { $match: { ...where, ...(audience ? { audience } : {}), ...(before ? { createdAt: { $lt: before } } : {}) } },
    { $sort: { createdAt: -1 } }, { $limit: PAGE + 1 },
    { $set: { likeCount: { $size: '$likes' }, likes: { $filter: { input: '$likes', as: 'one', cond: { $eq: ['$$one', mine(member)] } } }, replies: standing } },
    { $set: { replyCount: { $size: '$replies' }, replies: { $slice: ['$replies', -REPLIES_SHOWN] } } },
  ]);
  return { posts: await present(member, rows.slice(0, PAGE)), hasMore: rows.length > PAGE };
}

/** One post with everything under it. */
export async function readPost(member: Member, id: string): Promise<FeedPost> {
  const post = await AlumniPost.findOne({ $and: [await readable(member), { _id: id }] }).lean<IAlumniPost>();
  if (!post) throw ApiError.notFound('That post is no longer here.');
  return (await present(member, [post]))[0];
}

/** The audiences someone can read, and the ones they can write to. */
export async function feedChoices(member: Member) {
  const { campus, isAlumniOffice } = member.actor;
  const chapterName = await chapterNames(campus);
  const label = (audience: string) => ({ value: audience, label: audienceLabel(audience, chapterName) });
  const reads = audiencesOf(readerOf(member));
  if (!isAlumniOffice) return { reads: reads.map(label), writes: reads.map(label) };
  const [years, chapters] = await Promise.all([
    AlumniProfile.distinct('gradYear', { campus }),
    Chapter.find({ campus, archivedAt: { $exists: false } }).sort({ name: 1 }).select('_id').lean(),
  ]);
  const writes = ['college', ...years.sort((a, b) => b - a).map((year) => `batch:${year}`), ...chapters.map(({ _id }) => `chapter:${_id}`)];
  return { reads: reads.map(label), writes: writes.map(label) };
}

export async function createPost(member: Member, input: z.infer<typeof postSchema>): Promise<FeedPost> {
  const { actor } = member;
  if (!mayWriteTo(readerOf(member), input.audience)) throw ApiError.forbidden('You can only post to groups you are in.');
  if (input.official && !actor.isAlumniOffice) throw ApiError.forbidden('Only the alumni office can post as the college.');
  const { kind, value } = parseAudience(input.audience)!;
  if (kind === 'chapter' && !(await Chapter.exists({ _id: value, campus: actor.campus, archivedAt: { $exists: false } }))) {
    throw ApiError.notFound('That chapter has closed.');
  }
  const post = await AlumniPost.create({ ...input, campus: actor.campus, author: actor.id });
  return (await present(member, [post.toObject()]))[0];
}

async function act(member: Member, id: string, update: Record<string, unknown>, also: Record<string, unknown> = {}): Promise<IAlumniPost> {
  const post = await AlumniPost.findOneAndUpdate({ $and: [await readable(member), { _id: id, ...also }] }, update, { returnDocument: 'after', runValidators: true }).lean<IAlumniPost>();
  if (!post) throw ApiError.notFound('That post is no longer here.');
  return post;
}

export const likePost = async (member: Member, id: string, liked: boolean) =>
  (await present(member, [await act(member, id, liked ? { $addToSet: { likes: mine(member) } } : { $pull: { likes: mine(member) } })]))[0];

export const replyTo = async (member: Member, id: string, text: string) =>
  (await present(member, [await act(member, id, { $push: { replies: { _id: new Types.ObjectId(), author: mine(member), text, createdAt: new Date() } } }, { [`replies.${REPLY_LIMIT - 1}`]: { $exists: false } })]))[0];

export const removeReply = async (member: Member, id: string, replyId: string) =>
  (await present(member, [await act(member, id, { $pull: { replies: { _id: new Types.ObjectId(replyId), author: mine(member) } } })]))[0];

export async function removePost(member: Member, id: string): Promise<void> {
  const owns = member.actor.isAlumniOffice ? { $or: [{ author: mine(member) }, { official: true }] } : { author: mine(member) };
  const removed = await AlumniPost.deleteOne({ _id: id, campus: member.actor.campus, ...owns });
  if (removed.deletedCount === 0) throw ApiError.notFound('That post is no longer here.');
}

export async function reportPost(member: Member, id: string, reason: string): Promise<void> {
  const by = mine(member);
  const post = await AlumniPost.findOneAndUpdate(
    { $and: [await readable(member), { _id: id, 'reports.by': { $ne: by }, author: { $ne: by } }] },
    { $push: { reports: { by, reason, at: new Date() } } },
    { returnDocument: 'after' }
  ).lean<IAlumniPost>();
  // Reporting twice is not worth an error.
  if (post && post.reports.length >= HIDE_AFTER) await AlumniPost.updateOne({ _id: id }, { $set: { hiddenAt: new Date() } });
}

/* ───────────────── The office's side ───────────────── */

/** Staff see what is reported to them, and nothing else from groups they are not in. */
export async function reportedPosts(campus: string) {
  const posts = await AlumniPost.find({ campus, 'reports.0': { $exists: true } }).sort({ createdAt: -1 }).limit(100).lean<IAlumniPost[]>();
  const [byline, chapterName] = await Promise.all([bylines(campus, posts.flatMap((post) => [post.author, ...post.replies.map((reply) => reply.author)])), chapterNames(campus)]);
  return posts.map((post) => ({
    id: String(post._id), text: post.text, link: post.link, at: post.createdAt, author: byline(post.author).name, audience: audienceLabel(post.audience, chapterName),
    // The trouble may be in the replies, so they are part of what is judged.
    replies: post.replies.map((reply) => ({ id: String(reply._id), author: byline(reply.author).name, text: reply.text })),
    hidden: Boolean(post.hiddenAt), reports: post.reports.map(({ reason, at }) => ({ reason, at })),
  }));
}
export type ReportedPost = Awaited<ReturnType<typeof reportedPosts>>[number];

export async function decideReport(by: Actor, id: string, keep: boolean): Promise<void> {
  const where = { _id: id, campus: by.campus, 'reports.0': { $exists: true } };
  const post = keep
    ? await AlumniPost.findOneAndUpdate(where, { $set: { reports: [] }, $unset: { hiddenAt: 1, hiddenBy: 1 } }).lean()
    : await AlumniPost.findOneAndUpdate(where, { $set: { hiddenAt: new Date(), hiddenBy: new Types.ObjectId(by.id), reports: [] } }).lean();
  if (!post) throw ApiError.notFound('Someone has already dealt with this.');
  await recordAudit({ actor: by, action: keep ? 'post.kept' : 'content.hidden', target: { type: 'alumni_post', id, label: post.text.slice(0, 80) } });
}
