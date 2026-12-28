import { Types } from 'mongoose';
import { audienceLabel } from '@campus/core/alumni/audiences';
import { ApiError } from '@campus/core/api/errors';
import type { Actor } from '@campus/core/api/handler';
import { recordAudit } from '@campus/core/audit';
import type { AuditAction } from '@campus/core/models/AuditLog';
import { tellBack, tellHidden, type Hideable } from '@campus/core/moderation/hidings';
import AlumniPost, { type IAlumniPost } from '@campus/core/models/AlumniPost';
import { bylines, chapterNames } from './service';

/**
 * What the alumni office decides about posts that members report. Nothing is
 * deleted by it, so that a wrong call can be put right.
 */
const MOST = 100;
/** Members say why in their own words, which could give them away, so those are not passed on. */
const ABOUT = { app: 'alumni', reason: 'Members reported it' } as const;
/** Reported, and not decided yet. The office's front page counts the same. */
export const isWaiting = (campus: string) => ({ campus, 'reports.at': { $exists: true }, hiddenBy: { $exists: false } });
const isHidden = (campus: string) => ({ $or: [{ campus, hiddenAt: { $exists: true }, hiddenBy: { $exists: true } }, { campus, 'replies.hiddenAt': { $exists: true } }] });

/** Staff see what is reported to them, and nothing else from groups they are not in. */
async function present(campus: string, posts: IAlumniPost[]) {
  const [byline, chapterName] = await Promise.all([
    bylines(campus, posts.flatMap((post) => [post.author, ...post.replies.map((reply) => reply.author), ...(post.hiddenBy ? [post.hiddenBy] : [])])), chapterNames(campus),
  ]);
  return posts.map((post) => ({
    id: String(post._id), text: post.text, link: post.link, at: post.createdAt, author: byline(post.author).name, audience: audienceLabel(post.audience, chapterName),
    // The trouble may be in the replies, so they are part of what is judged.
    replies: post.replies.map((reply) => ({ id: String(reply._id), author: byline(reply.author).name, text: reply.text, hidden: Boolean(reply.hiddenAt) })),
    /** Out of sight: for now, because several people reported it, or because the office said so. */
    hidden: Boolean(post.hiddenAt), hiddenBy: post.hiddenBy ? byline(post.hiddenBy).name : null, hiddenAt: post.hiddenAt ?? null,
    reports: post.reports.map(({ reason, at }) => ({ reason, at })),
  }));
}
export type ReportedPost = Awaited<ReturnType<typeof present>>[number];

export const reportedPosts = async (campus: string) => present(campus, await AlumniPost.find(isWaiting(campus)).sort({ createdAt: -1 }).limit(MOST).lean<IAlumniPost[]>());
export const hiddenPosts = async (campus: string) => present(campus, await AlumniPost.find(isHidden(campus)).sort({ createdAt: -1 }).limit(MOST).lean<IAlumniPost[]>());

interface Rule {
  /** What it can be done to. */
  to(campus: string): object;
  change(by: Actor): object;
  action: AuditAction;
}
/** What the office can do with a post. */
const RULES = {
  keep: { to: isWaiting, change: () => ({ $set: { reports: [], keptAt: new Date() }, $unset: { hiddenAt: 1 } }), action: 'post.kept' },
  hide: { to: isWaiting, change: (by) => ({ $set: { hiddenAt: new Date(), hiddenBy: new Types.ObjectId(by.id) } }), action: 'content.hidden' },
  put_back: { to: (campus) => ({ campus, hiddenBy: { $exists: true } }), change: () => ({ $set: { reports: [], keptAt: new Date() }, $unset: { hiddenAt: 1, hiddenBy: 1 } }), action: 'content.restored' },
} as const satisfies Record<string, Rule>;
export type PostDecision = keyof typeof RULES;
export const POST_DECISIONS = Object.keys(RULES) as [PostDecision, ...PostDecision[]];

export async function decidePost(by: Actor, id: string, decision: PostDecision, message = ''): Promise<void> {
  const { to, change, action }: Rule = RULES[decision];
  const post = await AlumniPost.findOneAndUpdate({ _id: id, ...to(by.campus) }, change(by)).lean();
  if (!post) throw ApiError.notFound('Someone has already dealt with this.');
  await recordAudit({ actor: by, action, target: { type: 'alumni_post', id, label: post.text.slice(0, 80) } });
  if (decision === 'hide') await tellHidden({ ...ABOUT, campus: by.campus, kind: 'post', thing: 'post', target: post._id, author: post.author, by, message });
  if (decision === 'put_back') await tellBack(by, { app: 'alumni', target: post._id });
}

/** One reply can be the trouble, and the post and everyone else's answers fine. */
export async function decideReply(by: Actor, id: string, reply: string, hide: boolean, message = ''): Promise<void> {
  // Only where staff may look: a post that waits, or one they have hidden something of already.
  const post = await AlumniPost.findOneAndUpdate(
    { _id: id, $and: [{ $or: [isWaiting(by.campus), ...isHidden(by.campus).$or] }], replies: { $elemMatch: { _id: new Types.ObjectId(reply), hiddenAt: { $exists: !hide } } } },
    hide ? { $set: { 'replies.$.hiddenAt': new Date() } } : { $unset: { 'replies.$.hiddenAt': 1 } }
  ).lean<IAlumniPost>();
  if (!post) throw ApiError.notFound('Someone has already dealt with this.');
  const said = post.replies.find(({ _id }) => String(_id) === reply)!;
  await recordAudit({ actor: by, action: hide ? 'content.hidden' : 'content.restored', target: { type: 'alumni_reply', id: reply, label: said.text.slice(0, 80) } });
  if (hide) await tellHidden({ ...ABOUT, campus: by.campus, kind: 'reply', thing: 'reply', target: said._id, parent: post._id, author: said.author, by, message });
  else await tellBack(by, { app: 'alumni', target: said._id });
}

/** What the alumni app can hide, for telling whoever wrote it and for second looks. */
export const HIDEABLE: Hideable = {
  app: 'alumni',
  async textOf({ kind, target, parent, campus }) {
    const post = await AlumniPost.findOne({ _id: kind === 'reply' ? parent : target, campus }).select('text replies').lean<Pick<IAlumniPost, 'text' | 'replies'>>();
    return (kind === 'reply' ? post?.replies.find(({ _id }) => _id.equals(target))?.text : post?.text) ?? null;
  },
  putBack: (by, { kind, target, parent }) => (kind === 'reply' ? decideReply(by, String(parent), String(target), false) : decidePost(by, String(target), 'put_back')),
};
