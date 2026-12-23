import type { PipelineStage } from 'mongoose';
import InterviewSlot from '../models/InterviewSlot';
import MentorOffer from '../models/MentorOffer';
import MentoringProgramme from '../models/MentoringProgramme';
import { ReferralRequest } from '../models/Referral';
import { DAY_MS } from '../time';
import { daysBefore, within, type Share, type Span } from './span';

/** How long an alum has to say yes or no. */
export const REPLY_DAYS = 7;

/**
 * The two things a student asks for and then waits on. Office hours are not
 * here: those are booked at once, with nobody to wait for. Each says when the
 * alum answered, and when the student gave up first.
 */
interface Kind {
  find: (stages: PipelineStage[]) => Promise<unknown[]>;
  /** How many there are, of all of them or those nobody has answered. */
  count: (where: { campus: string; createdAt: object }, waiting?: boolean) => Promise<number>;
  answeredAt: object;
  gaveUp: object;
}
const ASKED: readonly Kind[] = [
  {
    find: (stages) => MentoringProgramme.aggregate(stages),
    count: (where, waiting = false) => MentoringProgramme.countDocuments({ ...where, ...(waiting ? { status: 'requested' } : {}) }),
    answeredAt: { $ifNull: ['$startedAt', { $cond: [{ $eq: ['$status', 'declined'] }, '$endedAt', null] }] },
    gaveUp: { $cond: [{ $eq: ['$status', 'withdrawn'] }, '$endedAt', null] },
  },
  {
    find: (stages) => ReferralRequest.aggregate(stages),
    count: (where, waiting = false) => ReferralRequest.countDocuments({ ...where, ...(waiting ? { status: 'asked' } : {}) }),
    answeredAt: { $min: { $map: { input: { $filter: { input: '$history', cond: { $in: ['$$this.status', ['accepted', 'declined']] } } }, in: '$$this.at' } } },
    gaveUp: { $min: { $map: { input: { $filter: { input: '$history', cond: { $eq: ['$$this.status', 'withdrawn'] } } }, in: '$$this.at' } } },
  },
];

/** Of the requests made in the span, how many were answered in time. One taken back before then is not counted. */
export async function answered(campus: string, asked: Span): Promise<Share> {
  const deadline = { $add: ['$createdAt', REPLY_DAYS * DAY_MS] };
  const inTime = (date: string) => ({ $and: [{ $gt: [date, null] }, { $lte: [date, deadline] }] });
  const parts = await Promise.all(
    ASKED.map(async ({ find, answeredAt, gaveUp }) => {
      const [row] = (await find([
        { $match: { campus, createdAt: within(asked) } },
        { $project: { createdAt: 1, answeredAt, gaveUp } },
        { $project: { yes: inTime('$answeredAt'), out: inTime('$gaveUp') } },
        { $match: { $or: [{ yes: true }, { out: false }] } },
        { $group: { _id: null, of: { $sum: 1 }, count: { $sum: { $cond: ['$yes', 1, 0] } } } },
      ])) as Share[];
      return row ?? { count: 0, of: 0 };
    })
  );
  return { count: sum(parts.map((part) => part.count)), of: sum(parts.map((part) => part.of)) };
}

const sum = (counts: readonly number[]) => counts.reduce((total, count) => total + count, 0);

export async function helpFigures(campus: string, span: Span) {
  const [mentors, asked, overdue, sessions, referred] = await Promise.all([
    MentorOffer.countDocuments({ campus, active: true }),
    Promise.all(ASKED.map((kind) => kind.count({ campus, createdAt: within(span) }))),
    Promise.all(ASKED.map((kind) => kind.count({ campus, createdAt: { $lt: daysBefore(span.to, REPLY_DAYS) } }, true))),
    InterviewSlot.countDocuments({ campus, origin: 'office_hours', status: 'completed', completedAt: within(span) }),
    ReferralRequest.countDocuments({ campus, referredAt: within(span) }),
  ]);
  return { mentors, asked: sum(asked), overdue: sum(overdue), sessions, referred };
}
