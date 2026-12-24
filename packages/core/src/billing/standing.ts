import type { Pilot } from '../models/Institute';
import { DAY_MS } from '../time';

/**
 * Where a college stands with its bill. Pure.
 *
 * Nobody is ever locked out, and nothing is deleted, for not paying. A college
 * whose plan has ended keeps everything it has; it cannot add to it.
 */
export const STANDINGS = ['free', 'trial', 'paid', 'grace', 'limited'] as const;
export type StandingState = (typeof STANDINGS)[number];

export interface Standing {
  state: StandingState;
  /** When the trial or the plan ends, or ended. */
  endsAt: Date | null;
  /** When things are held back, for a college that has nothing in hand. */
  limitedAt: Date | null;
  /** Whether what ends, or ended, is a trial. */
  trial: boolean;
}

export const pilotEnd = ({ startedAt, weeks }: Pick<Pilot, 'startedAt' | 'weeks'>): Date => new Date(startedAt.getTime() + weeks * 7 * DAY_MS);

interface Known {
  /** When charging began. Null while everything is free. */
  openedAt: Date | null;
  graceDays: number;
  pilot: Pick<Pilot, 'startedAt' | 'weeks'> | null;
  paidUntil: Date | null;
  /** The date by which a bank transfer the college has asked to make is expected. */
  transferBy: Date | null;
}

export function standingOf({ openedAt, graceDays, pilot, paidUntil, transferBy }: Known, now = new Date()): Standing {
  const trial = !paidUntil;
  const endsAt = paidUntil ?? (pilot ? pilotEnd(pilot) : null);
  // A college nobody has put on a trial has not been asked for anything.
  if (!openedAt || !endsAt) return { state: 'free', endsAt: null, limitedAt: null, trial: false };
  // A trial that was over before charging began gets its days of grace from then.
  const from = Math.max(endsAt.getTime(), openedAt.getTime());
  const limitedAt = new Date(Math.max(from + graceDays * DAY_MS, transferBy?.getTime() ?? 0));
  const state = endsAt > now ? (trial ? 'trial' : 'paid') : limitedAt > now ? 'grace' : 'limited';
  return { state, endsAt, limitedAt, trial };
}

/** How early the next year can be bought. */
export const RENEW_WITHIN_DAYS = 90;
export const canBuy = ({ state, endsAt }: Standing, now = new Date()): boolean => state !== 'paid' || endsAt!.getTime() - now.getTime() <= RENEW_WITHIN_DAYS * DAY_MS;

/** A price with its tax on top. Prices are whole rupees, so this is exact and comes apart again exactly. */
export const withTax = (price: number, rate: number): number => Math.round((price * (100 + rate)) / 100);
