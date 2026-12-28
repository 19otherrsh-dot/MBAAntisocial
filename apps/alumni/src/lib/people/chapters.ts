import { Types } from 'mongoose';
import { z } from 'zod';
import { ApiError } from '@campus/core/api/errors';
import type { Actor } from '@campus/core/api/handler';
import { recordAudit } from '@campus/core/audit';
import { A_MINUTE, forget, remember } from '@campus/core/cache';
import AlumniProfile from '@campus/core/models/AlumniProfile';
import { runBy, type Organiser } from '@campus/core/events/people';
import Chapter, { CHAPTER_KINDS } from '@campus/core/models/Chapter';
import { notify } from '@campus/core/notifications';
import type { Member } from '../member';

/** Groups within a college. Staff open and close them; people come and go as they like. */
export const chapterSchema = z.object({
  name: z.string().trim().min(2, 'Give it a name.').max(80),
  kind: z.enum(CHAPTER_KINDS),
  about: z.string().trim().max(300).default(''),
});

const open = (campus: string) => ({ campus, archivedAt: { $exists: false } });

const sizesOf = (campus: string) => `chapters:${campus}:`;
/** How many are in each chapter. The same for everyone, so it is added up once for all who ask. */
const sizesAt = (campus: string) =>
  remember(sizesOf(campus), A_MINUTE, async () => {
    const ids = await Chapter.find(open(campus)).distinct('_id');
    const rows = await AlumniProfile.aggregate<{ _id: Types.ObjectId; n: number }>([
      { $match: { campus, chapters: { $in: ids } } },
      { $unwind: '$chapters' },
      { $group: { _id: '$chapters', n: { $sum: 1 } } },
    ]);
    return new Map(rows.map(({ _id, n }) => [String(_id), n]));
  });

export async function listChapters(member: Member) {
  const { campus } = member.actor;
  const [chapters, sizes] = await Promise.all([
    Chapter.find(open(campus)).sort({ name: 1 }).lean(),
    sizesAt(campus),
  ]);
  const mine = new Set((member.profile?.chapters ?? []).map(String));
  return chapters.map(({ _id, name, kind, about, leads }) => ({
    id: String(_id), name, kind, about, members: sizes.get(String(_id)) ?? 0, joined: mine.has(String(_id)), leading: (leads ?? []).some((lead) => String(lead) === member.actor.id),
  }));
}
export type ChapterCard = Awaited<ReturnType<typeof listChapters>>[number];

export async function setChapter(member: Member, id: string, joined: boolean): Promise<void> {
  if (!member.profile) throw ApiError.forbidden('Chapters are for people who graduated from here.');
  if (joined && !(await Chapter.exists({ _id: id, ...open(member.actor.campus) }))) throw ApiError.notFound('That chapter has closed.');
  const chapter = new Types.ObjectId(id);
  await AlumniProfile.updateOne({ _id: member.profile._id }, joined ? { $addToSet: { chapters: chapter } } : { $pull: { chapters: chapter } });
  forget(sizesOf(member.actor.campus));
}

const MOST_LEADS = 5;
const nameOf = async (campus: string, users: readonly Types.ObjectId[]) =>
  (await AlumniProfile.find({ campus, user: { $in: users } }).select('user name gradYear').lean()).map(({ user, name, gradYear }) => ({ id: String(user), name, gradYear }));

export async function readChapter(member: Member, id: string) {
  const { campus } = member.actor;
  const chapter = await Chapter.findOne({ _id: id, ...open(campus) }).lean();
  if (!chapter) throw ApiError.notFound('That chapter has closed.');
  const leads = chapter.leads ?? [];
  const [people, listed, who] = await Promise.all([
    AlumniProfile.countDocuments({ campus, chapters: chapter._id }), AlumniProfile.countDocuments({ campus, chapters: chapter._id, listed: true }), nameOf(campus, leads),
  ]);
  return {
    id, name: chapter.name, kind: chapter.kind, about: chapter.about, members: people, unlisted: people - listed, leads: who, joined: (member.profile?.chapters ?? []).some((each) => String(each) === id),
    canManage: Boolean(member.actor.isAlumniOffice) || leads.some((lead) => String(lead) === member.actor.id),
  };
}
export type ChapterView = Awaited<ReturnType<typeof readChapter>>;

export const aboutSchema = z.object({ about: chapterSchema.shape.about });

/** The one thing about a chapter its leads can change. Its name and kind are the office's. */
export async function describeChapter(organiser: Organiser, id: string, about: string): Promise<void> {
  const { chapter: reach, campus } = runBy(organiser) as { campus: string; chapter?: { $in: Types.ObjectId[] } };
  const chapter = await Chapter.findOneAndUpdate({ $and: [{ _id: id }, reach ? { _id: reach } : {}], ...open(campus) }, { $set: { about } }, { runValidators: true }).lean();
  if (!chapter) throw ApiError.notFound('That chapter is not one of yours.');
  await recordAudit({ actor: organiser.actor, action: 'chapter.updated', target: { type: 'chapter', id, label: chapter.name } });
}

/** Puts someone in charge of a chapter, or stops them being. Only the office does this. */
export async function setLead(by: Actor, id: string, user: string, leads: boolean): Promise<void> {
  const { campus } = by;
  const profile = await AlumniProfile.findOne({ campus, user }).select('name').lean();
  if (leads && !profile) throw ApiError.notFound('They are not a member here.');
  const lead = new Types.ObjectId(user);
  const chapter = await Chapter.findOneAndUpdate(
    leads ? { _id: id, ...open(campus), leads: { $ne: lead }, [`leads.${MOST_LEADS - 1}`]: { $exists: false } } : { _id: id, campus, leads: lead }, leads ? { $addToSet: { leads: lead } } : { $pull: { leads: lead } }
  ).lean();
  if (!chapter) throw ApiError.conflict(leads ? `They lead it already, or it has ${MOST_LEADS} leads, which is the most.` : 'They do not lead it.');
  await recordAudit({ actor: by, action: leads ? 'chapter.lead_added' : 'chapter.lead_removed', target: { type: 'chapter', id, label: chapter.name }, detail: { lead: profile?.name ?? user } });
  if (!leads) return;
  // Someone who leads a chapter is in it.
  await AlumniProfile.updateOne({ campus, user }, { $addToSet: { chapters: chapter._id } });
  forget(sizesOf(campus));
  await notify({ user, kind: 'event', app: 'alumni', href: `/chapters/${id}`, title: `You now lead the ${chapter.name} chapter`, body: 'You can describe it and set up free events for its members.', actor: by.id });
}

export async function createChapter(by: Actor, input: z.infer<typeof chapterSchema>): Promise<{ id: string }> {
  const { campus } = by;
  // Opening one that was closed brings it back, with whoever had not left.
  const reopened = await Chapter.findOneAndUpdate(
    { campus, name: input.name, archivedAt: { $exists: true } },
    { $set: input, $unset: { archivedAt: 1 } }
  ).lean();
  const chapter = reopened ?? (await Chapter.create({ ...input, campus, createdBy: by.id }).catch((error: { code?: number }) => {
    if (error.code === 11000) throw ApiError.unprocessable('Some fields need fixing.', { name: 'There is already a chapter with that name.' });
    throw error;
  }));
  if (reopened) forget(sizesOf(campus));
  await recordAudit({ actor: by, action: 'chapter.created', target: { type: 'chapter', id: String(chapter._id), label: input.name } });
  return { id: String(chapter._id) };
}

export async function archiveChapter(by: Actor, id: string): Promise<void> {
  const chapter = await Chapter.findOneAndUpdate({ _id: id, ...open(by.campus) }, { $set: { archivedAt: new Date() } }).lean();
  if (!chapter) throw ApiError.notFound('That chapter has already closed.');
  await recordAudit({ actor: by, action: 'chapter.archived', target: { type: 'chapter', id, label: chapter.name } });
}
