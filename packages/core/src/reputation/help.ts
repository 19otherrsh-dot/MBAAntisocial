import { Types, type PipelineStage } from 'mongoose';
import InterviewQuestion from '../models/InterviewQuestion';
import InterviewSlot from '../models/InterviewSlot';
import MentoringProgramme from '../models/MentoringProgramme';
import { ReferralRequest } from '../models/Referral';
import Resource from '../models/Resource';
import { helpLevel, type HelpGiven, type HelpKind } from './levels';

export type { HelpGiven } from './levels';

type Tally = Array<{ _id: Types.ObjectId; count: number }>;
const count = (field: string): PipelineStage[] => [{ $group: { _id: `$${field}`, count: { $sum: 1 } } }];
/** What the person helped has to have thought of it, out of five, for it to count. */
const USEFUL = 4;
/** How many others have to have found something worth reading. */
const UPVOTES = 3;

/**
 * What counts as help. Each is counted from the thing itself, and only when
 * somebody else said it was useful: nobody can earn these on their own.
 */
const SOURCES: Record<HelpKind, (campus: string, ids: Types.ObjectId[]) => Promise<Tally>> = {
  sessions: (campus, ids) =>
    InterviewSlot.aggregate([{ $match: { campus, mentor: { $in: ids }, status: 'completed', 'menteeFeedback.scores.usefulness': { $gte: USEFUL } } }, ...count('mentor')]),
  programmes: (campus, ids) =>
    MentoringProgramme.aggregate([{ $match: { campus, mentor: { $in: ids }, status: 'ended', 'reviews.student.score': { $gte: USEFUL } } }, ...count('mentor')]),
  referrals: (campus, ids) =>
    ReferralRequest.aggregate([{ $match: { campus, author: { $in: ids }, referredAt: { $exists: true } } }, ...count('author')]),
  questions: (campus, ids) =>
    InterviewQuestion.aggregate([
      // Anonymous ones are left out: a count that moved would give the author away.
      { $match: { campus, contributor: { $in: ids }, anonymous: { $ne: true }, hiddenAt: { $exists: false }, upvoteCount: { $gte: UPVOTES } } },
      ...count('contributor'),
    ]),
  resources: (campus, ids) =>
    Resource.aggregate([{ $match: { campus, author: { $in: ids }, hiddenAt: { $exists: false }, upvoteCount: { $gte: UPVOTES } } }, ...count('author')]),
};
const KINDS = Object.keys(SOURCES) as HelpKind[];

/** Useful help given by each of these people at this college. Everyone asked about is in the answer. */
export async function helpGivenBy(campus: string, people: readonly string[]): Promise<Map<string, HelpGiven>> {
  const ids = [...new Set(people)].map((id) => new Types.ObjectId(id));
  const tallies = await Promise.all(KINDS.map(async (kind) => ({ kind, rows: ids.length ? await SOURCES[kind](campus, ids) : [] })));
  return new Map(
    ids.map((id) => {
      const counts = Object.fromEntries(tallies.map(({ kind, rows }) => [kind, rows.find((row) => row._id.equals(id))?.count ?? 0])) as Record<HelpKind, number>;
      const total = KINDS.reduce((sum, kind) => sum + counts[kind], 0);
      return [String(id), { counts, total, level: helpLevel(total) }];
    })
  );
}
