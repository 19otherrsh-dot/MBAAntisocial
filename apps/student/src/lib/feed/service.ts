import type { Types } from 'mongoose';
import type { z } from 'zod';
import { ApiError } from '@campus/core/api/errors';
import type { Actor } from '@campus/core/api/handler';
import { addReply, answersTo, countsOf, deletePosts, reactionsBy, repliesFrom, repliesTo, toggleReaction } from '@campus/core/feed/discussion';
import { sharedFeedOf } from '@campus/core/feed/reach';
import { instituteNames } from '@campus/core/institutes/directory';
import { BYLINE, seenFrom } from '@campus/core/membership/access';
import { PostReply, type IPostReply } from '@campus/core/models/Discussion';
import Post, { type IPost } from '@campus/core/models/Post';
import { notify } from '@campus/core/notifications';
import { apartFrom } from '@campus/core/safety/blocks';
import { award } from '@/lib/gamification';
import type { createPostSchema, feedQuerySchema } from '@/lib/validation';
import { feedFor, readablePost } from './access';

const AUTHOR_FIELDS = `name image ${BYLINE}`;
const GONE = () => ApiError.notFound('That post is not available.');

/** Posts can be shared across colleges, so everyone's college is shown by name. Who else they belong to is not. */
async function byliner() {
  const nameOf = await instituteNames();
  return <T extends { campus: string; author?: unknown }>(item: T): T => {
    const seen = seenFrom(item.campus, item);
    const author = seen.author as { campus?: string } | null;
    return author?.campus ? { ...seen, author: { ...author, campus: nameOf(author.campus) } } : seen;
  };
}

const shapeReply = ({ _id, author, content, markedUseful, createdAt }: IPostReply) => ({ _id: String(_id), author, content, markedUseful, createdAt });

/** Only what a page of the feed shows. Built field by field, so nothing kept about a post can slip out with it. */
async function present(viewer: string, posts: IPost[], apart: Types.ObjectId[]) {
  const ids = posts.map(({ _id }) => _id);
  const [bylined, mine, answers, unseen] = await Promise.all([byliner(), reactionsBy(viewer, ids), answersTo(ids, apart, AUTHOR_FIELDS), repliesFrom(apart, ids)]);
  return posts.map(bylined).map((post) => {
    const id = String(post._id);
    const answer = answers.get(id);
    return {
      _id: id, author: post.author, content: post.content, category: post.category, audience: post.audience, portal: post.portal, links: post.links, createdAt: post.createdAt, resolvedAt: post.resolvedAt,
      reactions: countsOf(post), myReactions: mine(id), commentCount: Math.max(0, post.commentCount - (unseen.get(id) ?? 0)),
      answer: answer ? shapeReply(bylined(answer)) : null,
      isOwn: String((post.author as { _id?: unknown } | null)?._id ?? post.author) === viewer,
    };
  });
}

/**
 * A page of the feed, newest first. `before` is the time of the last post
 * already shown, so a page far down costs what the first one does.
 */
export async function readFeed(actor: Actor, { scope, category, before, limit }: z.infer<typeof feedQuerySchema>) {
  const { parts, open, apart } = await feedFor(actor, scope);
  const wanted = { ...(category === 'all' ? {} : { category }), ...(before ? { createdAt: { $lt: before } } : {}) };
  const found = await Promise.all(parts.map((part) => Post.find({ ...part, ...wanted }).sort({ createdAt: -1 }).limit(limit + 1).populate('author', AUTHOR_FIELDS).lean<IPost[]>()));
  const rows = found.flat().sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, limit + 1);
  return { posts: await present(actor.id, rows.slice(0, limit), apart), more: rows.length > limit, open };
}

export async function writePost(actor: Actor, body: z.infer<typeof createPostSchema>) {
  const { _id } = await Post.create({
    ...body, author: actor.id, campus: actor.campus, batch: actor.batch, portal: actor.portal,
    // A page opened before the feed was closed may still offer everyone. It stays at the college then, for good.
    audience: body.audience === 'everyone' && !(await sharedFeedOf(actor.campus)) ? 'campus' : body.audience,
  });
  await award(actor.id, 'post_created', { entityType: 'post', entity: _id });
  const post = await Post.findById(_id).populate('author', AUTHOR_FIELDS).lean<IPost>();
  return (await present(actor.id, [post!], []))[0];
}

/** Whoever can read a post can answer it. */
async function post(actor: Actor, id: string): Promise<IPost> {
  const found = await readablePost(actor, id);
  if (!found) throw GONE();
  return found;
}
const own = async (actor: Actor, id: string, refusal: string): Promise<IPost> => {
  const found = await post(actor, id);
  if (String(found.author) !== actor.id) throw ApiError.forbidden(refusal);
  return found;
};

export async function readReplies(actor: Actor, id: string, after?: Date) {
  const { _id } = await post(actor, id);
  const [{ replies, more }, bylined] = await Promise.all([apartFrom(actor.id).then((apart) => repliesTo(_id, { apart, after }, AUTHOR_FIELDS)), byliner()]);
  return { replies: replies.map(bylined).map(shapeReply), more };
}

export async function react(actor: Actor, id: string, kind: Parameters<typeof toggleReaction>[2]) {
  const { _id, author } = await post(actor, id);
  const result = await toggleReaction(_id, actor.id, kind);
  // Once per post: un-reacting and re-reacting cannot pay twice.
  if (result.active && String(author) !== actor.id) await award(actor.id, 'reaction_given', { entityType: 'post', entity: _id });
  return { reaction: kind, ...result };
}

export async function reply(actor: Actor, id: string, content: string) {
  const under = await post(actor, id);
  const { _id } = await addReply(under, actor.id, content);
  if (String(under.author) !== actor.id) await award(actor.id, 'comment_posted', { entityType: 'comment', entity: _id });
  await notify({
    user: under.author, kind: 'post_reply', title: `${actor.name} replied to your post`, body: content.slice(0, 160), href: `/feed?post=${id}`,
    entityType: 'post', entity: under._id, actor: actor.id,
  });
  const [saved, bylined] = await Promise.all([PostReply.findById(_id).populate('author', AUTHOR_FIELDS).lean<IPostReply>(), byliner()]);
  return { reply: shapeReply(bylined(saved!)) };
}

/** Only the person who asked can say what answered it. */
export async function markUseful(actor: Actor, id: string, replyId: string) {
  const { _id } = await own(actor, id, 'Only the poster can mark a reply as useful.');
  const found = await PostReply.findOne({ _id: replyId, post: _id });
  if (!found) throw ApiError.notFound('That reply no longer exists.');
  // Marking your own reply useful paid you karma for talking to yourself.
  if (String(found.author) === actor.id) throw ApiError.badRequest('You cannot mark your own reply as useful.');
  found.markedUseful = !found.markedUseful;
  await found.save();
  if (found.markedUseful) await award(String(found.author), 'answer_marked_useful', { entityType: 'comment', entity: found._id });
  return { commentId: replyId, markedUseful: found.markedUseful };
}

export async function toggleResolved(actor: Actor, id: string) {
  const { _id, resolvedAt } = await own(actor, id, 'Only the poster can close a question.');
  const now = resolvedAt ? null : new Date();
  await Post.updateOne({ _id }, now ? { $set: { resolvedAt: now } } : { $unset: { resolvedAt: 1 } });
  return { resolvedAt: now };
}

/** Authors delete their own. Moderators hide instead, which keeps the record for the report trail. */
export async function deletePost(actor: Actor, id: string) {
  await deletePosts([(await own(actor, id, 'That is not your post.'))._id]);
  return { deleted: true };
}

/** One post by itself, for a link from a notification. */
export async function onePost(actor: Actor, id: string) {
  const found = await post(actor, id);
  const populated = await Post.findById(found._id).populate('author', AUTHOR_FIELDS).lean<IPost>();
  return { post: (await present(actor.id, [populated!], await apartFrom(actor.id)))[0] };
}
