import { z } from 'zod';
import AuditLog from '../models/AuditLog';
import type { Pilot } from '../models/Institute';
import { DAY_MS, startOfDay } from '../time';
import { answered, REPLY_DAYS } from './helping';
import { reachFigures } from './reach';
import { returned, RETURN_DAYS } from './returning';
import { daysBefore, percentOf, type Share } from './span';

const goal = z.coerce.number({ message: 'Enter a percentage.' }).int('Use a whole number.').min(1, 'Use 1 to 100.').max(100, 'Use 1 to 100.');
export const pilotFields = z.object({
  startedAt: z.coerce.date({ message: 'Choose a date.' }).min(new Date('2020-01-01'), 'Choose a later date.'),
  weeks: z.coerce.number({ message: 'Enter a number of weeks.' }).int('Use a whole number.').min(1, 'Use 1 to 52.').max(52, 'Use 1 to 52.'),
  goals: z.object({ joined: goal, returned: goal, answered: goal }),
});

export type Verdict = 'met' | 'not_yet' | 'too_early';
export interface Measure extends Share {
  id: keyof Pilot['goals'];
  label: string;
  goal: number;
  percent: number | null;
  verdict: Verdict;
}
/** Nobody to count yet is not the same as nobody doing it. */
export const verdictOn = (share: Share, goal: number): Verdict => {
  if (share.of === 0) return 'too_early';
  return (share.count / share.of) * 100 >= goal ? 'met' : 'not_yet';
};

/** How long back to look for the platform team having had to step in. */
const LATELY = 28;

/** How a trial is going against what was agreed for it. */
export async function pilotProgress(campus: string, { startedAt, weeks, goals }: Pilot, now = new Date()) {
  const since = (days: number) => ({ from: startedAt, to: daysBefore(now, days) });
  const lately = { campus, createdAt: { $gte: new Date(Math.max(daysBefore(now, LATELY).getTime(), startedAt.getTime())) } };
  const [reach, back, replies, byPlatform, byStaff] = await Promise.all([
    reachFigures(campus), returned(campus, since(RETURN_DAYS)), answered(campus, since(REPLY_DAYS)),
    AuditLog.countDocuments({ ...lately, actorRole: { $in: ['operator', 'server'] }, action: { $ne: 'college.pilot' } }),
    AuditLog.countDocuments({ ...lately, actorRole: { $in: ['alumni_office', 'admin'] } }),
  ]);
  const measure = (id: Measure['id'], label: string, share: Share): Measure => ({ id, label, ...share, goal: goals[id], percent: percentOf(share), verdict: verdictOn(share, goals[id]) });
  return {
    /** Which day of it this is, by the campus calendar: the first is 1, and 0 means it has not begun. */
    day: Math.max(0, Math.round((startOfDay(now).getTime() - startOfDay(startedAt).getTime()) / DAY_MS) + 1), days: weeks * 7,
    measures: [
      measure('joined', 'Joined, of alumni with a working email', { count: reach.total.reachableJoined, of: reach.total.reachable }),
      measure('returned', `Came back within ${RETURN_DAYS} days of joining`, back),
      measure('answered', `Requests for help answered within ${REPLY_DAYS} days`, replies),
    ],
    /** What each side did lately. Calls and messages leave no trace here. */
    alone: { byPlatform, byStaff, verdict: (byStaff === 0 ? 'too_early' : byPlatform === 0 ? 'met' : 'not_yet') as Verdict },
  };
}
export type PilotProgress = Awaited<ReturnType<typeof pilotProgress>>;
