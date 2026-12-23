import type { DuesTerm, IDuesMember, PlanKind } from '../models/Dues';

/** Arithmetic on membership terms. Pure. */
export interface Standing {
  lifetime: boolean;
  /** The last day it runs to. Absent for life, or when there is none. */
  endsAt?: Date;
}

export function standingOf(terms: readonly Pick<DuesTerm, 'to'>[]): Standing {
  if (terms.some((term) => !term.to)) return { lifetime: true };
  const last = terms.reduce<Date | undefined>((latest, { to }) => (!latest || to! > latest ? to : latest), undefined);
  return { lifetime: false, ...(last ? { endsAt: last } : {}) };
}

export const isCurrent = (member: Pick<IDuesMember, 'lifetime' | 'endsAt'> | null, now = new Date()): boolean =>
  Boolean(member && (member.lifetime || (member.endsAt && member.endsAt > now)));

/** A year on. 29 February becomes 28. */
export function yearAfter(date: Date): Date {
  const next = new Date(date);
  next.setUTCFullYear(date.getUTCFullYear() + 1);
  if (next.getUTCMonth() !== date.getUTCMonth()) next.setUTCDate(0);
  return next;
}

/** The stretch a new term covers. Renewing early adds to the end, so nobody loses the days they have left. */
export function nextTerm(kind: PlanKind, current: Standing, now: Date): { from: Date; to?: Date } {
  if (kind === 'lifetime') return { from: now };
  const from = current.endsAt && current.endsAt > now ? current.endsAt : now;
  return { from, to: yearAfter(from) };
}
