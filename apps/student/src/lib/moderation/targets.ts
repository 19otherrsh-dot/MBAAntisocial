import type { Types } from 'mongoose';
import { membersOf, membershipAt } from '@campus/core/membership/access';
import { Deck } from '@campus/core/models/Flashcard';
import Bounty from '@campus/core/models/Bounty';
import Post from '@campus/core/models/Post';
import { PracticeGroup, PracticeRating } from '@campus/core/models/Practice';
import type { ReportTarget } from '@campus/core/models/Report';
import Resource from '@campus/core/models/Resource';
import User from '@campus/core/models/User';
import Whisper from '@campus/core/models/Whisper';
import { studiesLine } from '@campus/core/portals/studies';
import type { Actor } from '@campus/core/api/handler';
import { readablePost } from '@/lib/feed/access';
import { recount } from '@campus/core/feed/discussion';
import { PostReply } from '@campus/core/models/Discussion';

/**
 * What can be reported: how a moderator sees it, and how it is taken down.
 * Something new to report is a new entry here.
 *
 * Every query names the college. A report carries an id someone sent us, so
 * without that a report filed here could take down something elsewhere.
 */
export interface Preview {
  /** Who or what the report is about, e.g. an author or a professor's name. */
  subject: string;
  text: string;
  /** False when the target has since been deleted or already hidden. */
  available: boolean;
  /** Put aside already, because several people reported it. */
  held?: boolean;
}
interface Reported {
  target: Types.ObjectId;
  excerpt?: string;
  parent?: Types.ObjectId;
  campus: string;
}
interface Hidden {
  hiddenAt: Date;
  hiddenBy: string;
  hiddenReason: string;
}
/** Whoever wrote it, who is told when it is hidden. */
interface Written {
  /** In a sentence to them: "Your post was hidden". */
  thing: string;
  by(report: Reported): Promise<unknown>;
  /** They wrote without their name, and moderators are not given it. */
  anonymous?: boolean;
}
interface Target {
  /** What the queue calls it. */
  preview(report: Reported): Promise<Preview | null>;
  /** Left out for people, who are suspended instead, and for what only one student ever saw. */
  hide?(report: Reported, by: Hidden): Promise<unknown>;
  /** Undoes it. Left out where hiding changed more than whether it can be seen. */
  show?(report: Reported): Promise<unknown>;
  /** Left out for people, and for what nobody wrote. */
  written?: Written;
  /** The college whose moderators deal with it, when that need not be the reporter's own. Null when the reporter cannot see it. */
  homeOf?(reporter: Actor, target: string, parent?: string): Promise<string | null>;
  /** Puts it out of sight until a moderator has looked, and back again. */
  hold?(report: Reported, held: boolean): Promise<unknown>;
}

const nameOf = (value: unknown): string => (value as { name?: string } | null)?.name ?? 'Unknown';
const at = ({ target, campus }: Reported) => ({ _id: target, campus });
/** Nothing left of having been hidden, or put aside before that. */
const BACK = { $unset: { hiddenAt: 1, hiddenBy: 1, hiddenReason: 1, heldAt: 1 } };

/** The number shown under the post follows what can be read there. */
async function changeReply(report: Reported, change: Record<string, unknown>): Promise<void> {
  const reply = await PostReply.findOneAndUpdate(at(report), change).select('post').lean();
  if (reply) await recount(reply.post);
}

export const REPORT_TARGETS: Record<ReportTarget, Target> = {
  post: {
    async preview(report) {
      const post = await Post.findOne(at(report)).select('content author heldAt hiddenAt').populate('author', 'name').lean();
      return post && { subject: nameOf(post.author), text: post.content, available: !post.hiddenAt, held: Boolean(post.heldAt) };
    },
    hide: (report, by) => Post.updateOne(at(report), { $set: by }),
    show: (report) => Post.updateOne(at(report), BACK),
    written: { thing: 'post', by: async (report) => (await Post.findOne(at(report)).select('author').lean())?.author },
    homeOf: async (reporter, target) => (await readablePost(reporter, target))?.campus ?? null,
    hold: (report, held) => Post.updateOne(at(report), held ? { $set: { heldAt: new Date() } } : { $unset: { heldAt: 1 } }),
  },
  comment: {
    async preview(report) {
      const reply = await PostReply.findOne(at(report)).select('content author heldAt hiddenAt').populate('author', 'name').lean();
      return reply && { subject: nameOf(reply.author), text: reply.content, available: !reply.hiddenAt, held: Boolean(reply.heldAt) };
    },
    hide: (report, { hiddenAt }) => changeReply(report, { $set: { hiddenAt } }),
    show: (report) => changeReply(report, BACK),
    written: { thing: 'reply', by: async (report) => (await PostReply.findOne(at(report)).select('author').lean())?.author },
    homeOf: async (reporter, _target, parent) => (parent && (await readablePost(reporter, parent))?.campus) || null,
    hold: (report, held) => changeReply(report, held ? { $set: { heldAt: new Date() } } : { $unset: { heldAt: 1 } }),
  },
  resource: {
    async preview(report) {
      const resource = await Resource.findOne(at(report)).select('title description author hiddenAt').populate('author', 'name').lean();
      return resource && { subject: nameOf(resource.author), text: [resource.title, resource.description].filter(Boolean).join(' — '), available: !resource.hiddenAt };
    },
    hide: (report, by) => Resource.updateOne(at(report), { $set: by }),
    show: (report) => Resource.updateOne(at(report), BACK),
    written: { thing: 'shared file', by: async (report) => (await Resource.findOne(at(report)).select('author').lean())?.author },
  },
  whisper: {
    // The author stays unpublished even here: a moderator judges the words,
    // and does not need to know who wrote them to take them down.
    async preview(report) {
      const whisper = await Whisper.findOne(at(report)).select('targetName content hiddenAt').lean();
      return whisper && { subject: `About ${whisper.targetName}`, text: whisper.content, available: !whisper.hiddenAt };
    },
    // The one place a takedown really matters: an anonymous review names a real person.
    hide: (report, by) => Whisper.updateOne(at(report), { $set: by }),
    show: (report) => Whisper.updateOne(at(report), BACK),
    written: { thing: 'review', anonymous: true, by: async (report) => (await Whisper.findOne(at(report)).select('author').lean())?.author },
  },
  practice: {
    async preview(report) {
      const group = await PracticeGroup.findOne(at(report)).select('title host cancelledAt').populate('host', 'name').lean();
      return group && { subject: nameOf(group.host), text: group.title || 'A surprise topic', available: !group.cancelledAt };
    },
    hide: (report, { hiddenAt }) => PracticeGroup.updateOne(at(report), { $set: { cancelledAt: hiddenAt, title: 'Removed by a moderator' } }),
    written: { thing: 'practice topic', by: async (report) => (await PracticeGroup.findOne(at(report)).select('host').lean())?.host },
  },
  /** Feedback after a practice. The reader is not told who wrote it. A moderator is, because a cruel note is something someone did. */
  practice_note: {
    async preview(report) {
      const rating = await PracticeRating.findOne(at(report)).select('note from hiddenAt').populate('from', 'name').lean();
      return rating && { subject: nameOf(rating.from), text: rating.note, available: !rating.hiddenAt };
    },
    hide: (report, { hiddenAt }) => PracticeRating.updateOne(at(report), { $set: { hiddenAt } }),
    show: (report) => PracticeRating.updateOne(at(report), BACK),
    written: { thing: 'practice feedback', by: async (report) => (await PracticeRating.findOne(at(report)).select('from').lean())?.from },
  },
  deck: {
    async preview(report) {
      const deck = await Deck.findOne({ ...at(report), shared: true }).select('title about owner hiddenAt').populate('owner', 'name').lean();
      return deck && { subject: nameOf(deck.owner), text: [deck.title, deck.about].filter(Boolean).join(': '), available: !deck.hiddenAt };
    },
    hide: (report, { hiddenAt }) => Deck.updateOne(at(report), { $set: { hiddenAt } }),
    show: (report) => Deck.updateOne(at(report), BACK),
    written: { thing: 'flashcard deck', by: async (report) => (await Deck.findOne(at(report)).select('owner').lean())?.owner },
  },
  split: {
    async preview(report) {
      const split = await Bounty.findOne(at(report)).select('title description owner hiddenAt').populate('owner', 'name').lean();
      return split && { subject: nameOf(split.owner), text: [split.title, split.description].filter(Boolean).join(': '), available: !split.hiddenAt };
    },
    hide: (report, { hiddenAt }) => Bounty.updateOne(at(report), { $set: { hiddenAt } }),
    show: (report) => Bounty.updateOne(at(report), BACK),
    written: { thing: 'cost split', by: async (report) => (await Bounty.findOne(at(report)).select('owner').lean())?.owner },
  },
  ai: {
    preview: async ({ excerpt }) => ({ subject: 'An answer from the AI', text: excerpt ?? '', available: true }),
  },
  user: {
    async preview({ target, campus }) {
      const person = await User.findOne({ _id: target, ...membersOf(campus) }).select('name campus batch portal course department years year senior role memberships').lean();
      const user = person && membershipAt(person, campus);
      return user ? { subject: person.name, text: `${studiesLine(user)} · ${user.batch}`, available: !user.suspendedAt } : null;
    },
  },
};
