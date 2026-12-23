import AlumniProfile from '../models/AlumniProfile';
import { DAY_MS } from '../time';
import { daysBefore, within, type Share, type Span } from './span';

/** How long someone has to come back in, to count as having come back. */
export const RETURN_DAYS = 30;

/** Of the people who joined in the span, how many came again on another day soon after. */
export async function returned(campus: string, joined: Span): Promise<Share> {
  const cohort = { campus, createdAt: within(joined) };
  const [of, count] = await Promise.all([
    AlumniProfile.countDocuments(cohort),
    AlumniProfile.countDocuments({ ...cohort, $expr: { $and: [{ $gt: ['$visits.second', null] }, { $lte: ['$visits.second', { $add: ['$createdAt', RETURN_DAYS * DAY_MS] }] }] } }),
  ]);
  return { count, of };
}

export const activeWithin = (campus: string, days: number, now: Date) => AlumniProfile.countDocuments({ campus, 'visits.last': { $gte: daysBefore(now, days) } });
