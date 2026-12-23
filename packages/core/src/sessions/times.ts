import { zonedParts, zonedTime, DAY_MS } from '../time';

/** Bookings start on, and take up, whole quarter hours. */
export const QUARTER_MS = 15 * 60_000;

export interface Interval {
  start: Date;
  end: Date;
}
export const overlaps = (a: Interval, b: Interval) => a.start < b.end && b.start < a.end;

/** The quarter hours a booking takes up. The database refuses two bookings that share one. */
export function holdsFor(start: Date, end: Date): Date[] {
  const holds: Date[] = [];
  for (let at = Math.floor(start.getTime() / QUARTER_MS) * QUARTER_MS; at < end.getTime(); at += QUARTER_MS) holds.push(new Date(at));
  return holds;
}

/** One stretch of a week that is kept free, in minutes from midnight. */
export interface OfficeHours {
  /** 0 = Sunday … 6 = Saturday. */
  day: number;
  from: number;
  to: number;
}

/**
 * The start times someone could be booked at. Pure.
 *
 * Office hours are kept on the mentor's own clock, wherever they live: "Tuesday
 * at six" in London stays at six when the clocks change, and a student in
 * India sees it move by an hour.
 */
export function openTimes(input: {
  hours: readonly OfficeHours[];
  timeZone: string;
  minutes: number;
  /** Already taken, from any source. */
  busy: readonly Interval[];
  from: Date;
  to: Date;
}): Date[] {
  const { hours, timeZone, minutes, busy, from, to } = input;
  const length = minutes * 60_000;
  const step = Math.max(length, QUARTER_MS);
  const times: Date[] = [];
  // A day early and late, because the mentor's day may be another date here. Half
  // days, so a date is never stepped over when the clocks change.
  for (let day = from.getTime() - DAY_MS; day <= to.getTime() + DAY_MS; day += DAY_MS / 2) {
    const date = zonedParts(new Date(day), timeZone);
    for (const block of hours) {
      if (block.day !== date.weekday) continue;
      const opens = zonedTime({ year: date.year, month: date.month, day: date.day, minute: block.from }, timeZone).getTime();
      const closes = zonedTime({ year: date.year, month: date.month, day: date.day, minute: block.to }, timeZone).getTime();
      for (let at = opens; at + length <= closes; at += step) {
        const slot = { start: new Date(at), end: new Date(at + length) };
        if (slot.start >= from && slot.start <= to && !busy.some((other) => overlaps(slot, other))) times.push(slot.start);
      }
    }
  }
  // Most dates are visited twice.
  return [...new Map(times.map((time) => [time.getTime(), time])).values()].sort((a, b) => a.getTime() - b.getTime());
}

export const isTimeZone = (value: string): boolean => {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return true;
  } catch {
    return false;
  }
};
