import type { Rhythm } from '../payments/provider';

/** When a pledge falls due. Pure. */
const MONTHS: Record<Rhythm, number> = { month: 1, quarter: 3, year: 12 };
export const RHYTHM_META: Record<Rhythm, { label: string; each: string }> = {
  month: { label: 'Every month', each: 'a month' }, quarter: { label: 'Every three months', each: 'every three months' }, year: { label: 'Every year', each: 'a year' },
};
/** The longest a bank is asked to go on by itself: ten years. */
export const LONGEST: Record<Rhythm, number> = { month: 120, quarter: 40, year: 10 };

/** The same day `n` turns later. The 31st becomes the last day of a shorter month, and the 31st again after it. */
export function dueOn(start: Date, every: Rhythm, n: number): Date {
  const due = new Date(start);
  const day = start.getUTCDate();
  due.setUTCDate(1);
  due.setUTCMonth(due.getUTCMonth() + n * MONTHS[every]);
  const last = new Date(Date.UTC(due.getUTCFullYear(), due.getUTCMonth() + 1, 0)).getUTCDate();
  due.setUTCDate(Math.min(day, last));
  return due;
}

/**
 * What is due next, or null when the promise is kept. Someone who promised a
 * number of gifts still owes the ones they missed. Someone giving for as long
 * as they like owes nothing for the months they skipped.
 */
export function nextDue({ startsOn, every, times }: { startsOn: Date; every: Rhythm; times: number | null }, given: number, now: Date): Date | null {
  if (times !== null) return given >= times ? null : dueOn(startsOn, every, given);
  let n = given;
  while (dueOn(startsOn, every, n) <= now && n < given + 1200) n += 1;
  return dueOn(startsOn, every, n);
}
