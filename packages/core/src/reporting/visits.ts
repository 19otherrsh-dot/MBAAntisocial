import { startOfDay } from '../time';

/**
 * Whether people come back, from three days per person: the first they came,
 * the next, and the latest. Nothing is kept about what they did, or how often.
 * Pure.
 */
export interface Visits {
  first: Date;
  second?: Date;
  last: Date;
}

/** What today's visit adds, or null when today is already noted. */
export function visitChange(visits: Visits | undefined, now: Date): Partial<Visits> | null {
  const today = startOfDay(now);
  if (!visits) return { first: today, last: today };
  if (visits.last >= today) return null;
  return visits.second ? { last: today } : { second: today, last: today };
}
