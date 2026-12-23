import { Types } from 'mongoose';
import { z } from 'zod';
import { ApiError } from '@campus/core/api/errors';
import type { Actor } from '@campus/core/api/handler';
import { recordAudit } from '@campus/core/audit';
import AlumniProfile from '@campus/core/models/AlumniProfile';
import Chapter, { CHAPTER_KINDS } from '@campus/core/models/Chapter';
import type { Member } from '../member';

/** Groups within a college. Staff open and close them; people come and go as they like. */
export const chapterSchema = z.object({
  name: z.string().trim().min(2, 'Give it a name.').max(80),
  kind: z.enum(CHAPTER_KINDS),
  about: z.string().trim().max(300).default(''),
});

const open = (campus: string) => ({ campus, archivedAt: { $exists: false } });

export async function listChapters(member: Member) {
  const { campus } = member.actor;
  const [chapters, sizes] = await Promise.all([
    Chapter.find(open(campus)).sort({ name: 1 }).lean(),
    AlumniProfile.aggregate<{ _id: Types.ObjectId; n: number }>([
      { $match: { campus, 'chapters.0': { $exists: true } } },
      { $unwind: '$chapters' },
      { $group: { _id: '$chapters', n: { $sum: 1 } } },
    ]),
  ]);
  const size = new Map(sizes.map(({ _id, n }) => [String(_id), n]));
  const mine = new Set((member.profile?.chapters ?? []).map(String));
  return chapters.map(({ _id, name, kind, about }) => ({
    id: String(_id), name, kind, about, members: size.get(String(_id)) ?? 0, joined: mine.has(String(_id)),
  }));
}
export type ChapterCard = Awaited<ReturnType<typeof listChapters>>[number];

export async function setChapter(member: Member, id: string, joined: boolean): Promise<void> {
  if (!member.profile) throw ApiError.forbidden('Chapters are for people who graduated from here.');
  if (joined && !(await Chapter.exists({ _id: id, ...open(member.actor.campus) }))) throw ApiError.notFound('That chapter has closed.');
  const chapter = new Types.ObjectId(id);
  await AlumniProfile.updateOne({ _id: member.profile._id }, joined ? { $addToSet: { chapters: chapter } } : { $pull: { chapters: chapter } });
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
  await recordAudit({ actor: by, action: 'chapter.created', target: { type: 'chapter', id: String(chapter._id), label: input.name } });
  return { id: String(chapter._id) };
}

export async function archiveChapter(by: Actor, id: string): Promise<void> {
  const chapter = await Chapter.findOneAndUpdate({ _id: id, ...open(by.campus) }, { $set: { archivedAt: new Date() } }).lean();
  if (!chapter) throw ApiError.notFound('That chapter has already closed.');
  await recordAudit({ actor: by, action: 'chapter.archived', target: { type: 'chapter', id, label: chapter.name } });
}
