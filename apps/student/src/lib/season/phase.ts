import { DAY_MS, dayKey, daysBetween } from '@campus/core/time';
import type { SeasonAudience } from '@campus/core/constants';

/** How far ahead of day one the app starts counting down. */
export const COUNTDOWN_DAYS = 56;

export type SeasonPhase =
  | { state: 'off' }
  /** Not started; `days` until it does. */
  | { state: 'countdown'; days: number }
  /** Under way; `day` is 1 on the first day. */
  | { state: 'live'; day: number; daysLeft: number };

/** Where a season stands today, in campus calendar days. Pure. */
export function seasonPhase(season: { startsAt: Date; endsAt: Date } | null, now: Date): SeasonPhase {
  if (!season) return { state: 'off' };
  const today = dayKey(now);
  const untilStart = daysBetween(today, dayKey(season.startsAt));
  const untilEnd = daysBetween(today, dayKey(season.endsAt));
  if (untilEnd < 0 || untilStart > COUNTDOWN_DAYS) return { state: 'off' };
  if (untilStart > 0) return { state: 'countdown', days: untilStart };
  return { state: 'live', day: 1 - untilStart, daysLeft: untilEnd };
}

export function audienceFor(year: 1 | 2): SeasonAudience[] {
  return year === 1 ? ['all', 'first_years'] : ['all', 'second_years'];
}

/** The span shown as "this week": today and the six days after it. */
export const VISIT_WINDOW_MS = 7 * DAY_MS;
