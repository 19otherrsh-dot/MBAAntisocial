import { dayKey, startOfDay, zonedParts, zonedTime } from '../time';

/**
 * The allowances an AI request is checked against.
 *
 * Each quota names a counter and says when it resets; the meter knows nothing
 * else about it. A new limit (per plan, per feature) is a new entry, not a
 * change to the meter. Pure, so the windows are testable without a database.
 */
export interface AiCaller {
  id: string;
  campus: string;
}

export interface AiQuota {
  name: 'person' | 'campus';
  /** The usual limit. `limitFor`, when present, decides it per caller. */
  limit: number;
  limitFor?(caller: AiCaller): Promise<number>;
  /** Which counter this caller draws on right now, and when it starts again. */
  window(caller: AiCaller, now: Date): { key: string; resetsAt: Date };
  /** Shown to the person when it runs out. */
  message: string;
}

/** "2026-12", as the campus calendar sees it. */
export function monthKey(date: Date = new Date()): string {
  return dayKey(date).slice(0, 7);
}

export const limitOf = (quota: AiQuota, caller: AiCaller) => quota.limitFor?.(caller) ?? Promise.resolve(quota.limit);

export function personDaily(limit: number): AiQuota {
  return {
    name: 'person',
    limit,
    window: (caller, now) => ({ key: `person:${caller.id}:${dayKey(now)}`, resetsAt: startOfDay(now, 1) }),
    message: `That is your ${limit} AI replies for today. They reset at midnight. You can still book a mock with a senior.`,
  };
}

export function campusMonthly(limit: number, limitFor?: AiQuota['limitFor']): AiQuota {
  return {
    name: 'campus',
    limit,
    limitFor,
    window: (caller, now) => {
      const { year, month } = zonedParts(now);
      return { key: `campus:${caller.campus}:${monthKey(now)}`, resetsAt: zonedTime({ year, month: month + 1, day: 1 }) };
    },
    message: 'Your campus has used its AI allowance for this month. It resets on the 1st; an admin can see the usage.',
  };
}
