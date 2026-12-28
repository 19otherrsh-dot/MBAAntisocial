import { Types } from 'mongoose';
import { ApiError } from '../api/errors';
import type { Actor } from '../api/handler';
import { recordAudit } from '../audit';
import Hiding, { type IHiding } from '../models/Hiding';
import type { AppId } from '../models/Institute';
import User from '../models/User';
import { notify } from '../notifications';

/**
 * Being fair to whoever wrote what was hidden. They are told, with the reason
 * and never with who reported it or who decided, and can ask once for somebody
 * to look again. Both apps use this; what each can hide is its own affair.
 */
export interface Hideable {
  app: AppId;
  /** What it says, or null once whoever wrote it has deleted it. */
  textOf(hiding: IHiding): Promise<string | null>;
  /** Puts it back where it was, and says so with `tellBack`. */
  putBack(by: Actor, hiding: IHiding): Promise<unknown>;
}

const pageOf = (id: unknown) => `/hidden/${String(id)}`;

type NewHiding = Pick<IHiding, 'campus' | 'app' | 'kind' | 'target' | 'thing' | 'reason'> &
  Partial<Pick<IHiding, 'parent' | 'ref' | 'message' | 'anonymous' | 'final'>> & { author: unknown; by: Pick<Actor, 'id'> };

/** Notes that something was hidden, and tells whoever wrote it. */
export async function tellHidden({ author, by, ...hiding }: NewHiding): Promise<void> {
  // Hiding one's own is no news to anybody.
  if (String(author) === by.id) return;
  const { _id } = await Hiding.create({ ...hiding, author: new Types.ObjectId(String(author)), hiddenBy: new Types.ObjectId(by.id), hiddenAt: new Date() });
  await notify({
    user: String(author), kind: 'moderation_action', app: hiding.app, href: pageOf(_id),
    title: `Your ${hiding.thing} was hidden`,
    body: `${hiding.reason}. ${hiding.final ? 'Open this to see it.' : 'If you think that is wrong, you can ask for a second look.'}`,
  });
}

/** Notes that it is back, whoever asked for that, and tells them. */
export async function tellBack(by: Pick<Actor, 'id'>, { app, target }: Pick<IHiding, 'app' | 'target'>): Promise<void> {
  const answer = { by: new Types.ObjectId(by.id), at: new Date(), message: '' };
  const hiding = await Hiding.findOneAndUpdate({ app, target, backAt: { $exists: false } }, { $set: { backAt: answer.at, waiting: false, answer } }, { sort: { hiddenAt: -1 } }).lean<IHiding>();
  if (!hiding) return;
  await notify({
    user: hiding.author, kind: 'moderation_action', app, href: pageOf(hiding._id),
    title: `Your ${hiding.thing} is back`, body: 'A moderator looked at it again. Everyone who could see it before can see it now.',
  });
}

/* ───────────────── Whoever wrote it ───────────────── */

/** What they see: their own words, why, and where it stands. */
export async function ownHiding(source: Hideable, actor: Pick<Actor, 'id'>, id: string) {
  const hiding = await Hiding.findOne({ _id: id, app: source.app, author: actor.id }).lean<IHiding>();
  if (!hiding) throw ApiError.notFound('There is nothing here for you.');
  const text = await source.textOf(hiding);
  const { thing, reason, message, hiddenAt, asked, waiting, answer, backAt, final } = hiding;
  return {
    id, thing, reason, message, hiddenAt, text, final,
    asked: asked ?? null, waiting, backAt: backAt ?? null,
    /** Looked at again, and still hidden. Who did is not said. */
    stands: answer && !backAt ? { at: answer.at, message: answer.message } : null,
    canAsk: Boolean(text) && !asked && !backAt && !final,
  };
}
export type OwnHiding = Awaited<ReturnType<typeof ownHiding>>;

/** Once for each time something is hidden. */
export async function askAgain(source: Hideable, actor: Pick<Actor, 'id'>, id: string, why: string): Promise<void> {
  const open = { _id: id, app: source.app, author: actor.id, final: false, asked: { $exists: false }, backAt: { $exists: false } };
  const hiding = await Hiding.findOneAndUpdate(open, { $set: { asked: { why, at: new Date() }, waiting: true } }).lean<IHiding>();
  if (!hiding) throw ApiError.conflict('You have asked already, or it is back.');
}

/* ───────────────── Moderators ───────────────── */

const MOST = 50;
const isWaiting = (campus: string, app: AppId) => ({ campus, app, waiting: true });
export const looksWaiting = (campus: string, app: AppId): Promise<number> => Hiding.countDocuments(isWaiting(campus, app));

/** Who is waiting for a second look, the longest first. */
export async function waitingLooks(source: Hideable, by: Pick<Actor, 'id' | 'campus'>) {
  const found = await Hiding.find(isWaiting(by.campus, source.app)).sort({ 'asked.at': 1 }).limit(MOST).lean<IHiding[]>();
  const [texts, people] = await Promise.all([
    Promise.all(found.map((hiding) => source.textOf(hiding))),
    User.find({ _id: { $in: found.flatMap(({ author, hiddenBy }) => [author, hiddenBy]) } }).select('name').lean(),
  ]);
  const nameOf = new Map(people.map(({ _id, name }) => [String(_id), name]));
  // Deleted since by whoever wrote it, so there is nothing left to look at.
  const gone = found.filter((_, i) => texts[i] === null).map(({ _id }) => _id);
  if (gone.length) await Hiding.updateMany({ _id: { $in: gone } }, { $set: { waiting: false } });
  return found.flatMap((hiding, i) => {
    const text = texts[i];
    if (text === null) return [];
    return [{
      id: String(hiding._id), thing: hiding.thing, text, reason: hiding.reason, why: hiding.asked?.why ?? '', askedAt: hiding.asked?.at ?? null,
      author: hiding.anonymous ? null : (nameOf.get(String(hiding.author)) ?? 'Someone who has left'),
      hiddenBy: nameOf.get(String(hiding.hiddenBy)) ?? 'Someone who has left', hiddenAt: hiding.hiddenAt,
      /** A second look is better taken by a second person, where there is one. */
      yours: String(hiding.hiddenBy) === by.id,
    }];
  });
}
export type Look = Awaited<ReturnType<typeof waitingLooks>>[number];

/** Settles it, for good either way. */
export async function answerLook(source: Hideable, by: Actor, id: string, putBack: boolean, message: string): Promise<void> {
  // Taken first, so that of two moderators answering at once only one goes ahead.
  const hiding = await Hiding.findOneAndUpdate({ _id: id, ...isWaiting(by.campus, source.app) }, { $set: { waiting: false } }).lean<IHiding>();
  if (!hiding) throw ApiError.conflict('Another moderator has already answered this.');
  try {
    if (putBack) return void (await source.putBack(by, hiding));
    await Hiding.updateOne({ _id: hiding._id }, { $set: { answer: { by: by.id, at: new Date(), message } } });
  } catch (error) {
    await Hiding.updateOne({ _id: hiding._id }, { $set: { waiting: true } });
    throw error;
  }
  await recordAudit({ actor: by, action: 'content.upheld', target: { type: hiding.kind, id: String(hiding.target) }, detail: { note: message } });
  await notify({
    user: hiding.author, kind: 'moderation_action', app: hiding.app, href: pageOf(hiding._id),
    title: `Your ${hiding.thing} stays hidden`, body: 'A moderator looked at it again. Open this to read what they said.',
  });
}
