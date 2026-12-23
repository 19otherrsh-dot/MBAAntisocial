import { DAY_MS } from '../time';

export interface Span {
  from: Date;
  to: Date;
}
export const daysBefore = (date: Date, days: number): Date => new Date(date.getTime() - days * DAY_MS);
/**
 * The people or requests whose time was up within the span. Someone who joined
 * yesterday has not failed to come back, so they are not counted yet.
 */
export const matured = ({ from, to }: Span, days: number): Span => ({ from: daysBefore(from, days), to: daysBefore(to, days) });
export const within = ({ from, to }: Span) => ({ $gte: from, $lt: to });

/** Some of a whole. */
export interface Share {
  count: number;
  of: number;
}
/** Rounded down, so it never says a goal is reached when it is not. */
export const percentOf = ({ count, of }: Share): number | null => (of === 0 ? null : Math.floor((count / of) * 100));
