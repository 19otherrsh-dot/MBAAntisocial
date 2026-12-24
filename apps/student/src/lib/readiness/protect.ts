import { MIN_REPORTABLE_COHORT } from '@campus/core/constants';

/**
 * Makes figures about groups of people safe to show. Pure.
 *
 * Three things would give someone away, and each is closed here:
 *
 * 1. A small group. Groups under five are added together, and if that is still
 *    under five, the next smallest joins them.
 * 2. A small number inside a big group. "1 of 40 has no CV" is a person, so
 *    fewer than five, or all but fewer than five, is said in words.
 *    Under ten people even the words would tell: of exactly five, "all but
 *    fewer than five" can only be all of them. So nothing is said about them.
 * 3. Taking one figure from another. The groups add up to the whole, so if one
 *    group's figure is held back, a second is too, or it could be worked out.
 */
export interface Counted {
  key: string;
  label: string;
  people: number;
  done: Record<string, number>;
}
/** `few`: under five. `most`: all but under five. `held`: held back, because the group is under ten or to protect another figure. Otherwise a percentage. */
export type Shown = number | 'few' | 'most' | 'held';
export interface SafeGroup {
  key: string;
  label: string;
  people: number;
  shares: Record<string, Shown>;
}

const MIN = MIN_REPORTABLE_COHORT;

/** For a figure on its own. A handful can be traced to people; none at all cannot. */
export const unlessFew = (count: number): number | null => (count > 0 && count < MIN ? null : count);

const together = (groups: readonly Counted[], label: string): Counted => ({
  key: groups.map(({ key }) => key).join('+'), label,
  people: groups.reduce((sum, { people }) => sum + people, 0),
  done: Object.fromEntries(Object.keys(groups[0].done).map((step) => [step, groups.reduce((sum, { done }) => sum + done[step], 0)])),
});

/** Enough people for "few" and "most" to leave some doubt. */
const ENOUGH = 2 * MIN;

export function shown(count: number, people: number): Shown {
  if (people < ENOUGH) return 'held';
  if (count < MIN) return 'few';
  if (people - count < MIN) return 'most';
  return Math.round((count / people) * 20) * 5;
}

/** Groups big enough to show, or none if the whole is too small. */
export function mergeSmall(groups: readonly Counted[]): Counted[] {
  const real = groups.filter(({ people }) => people > 0);
  const big = real.filter(({ people }) => people >= MIN).sort((a, b) => a.people - b.people);
  const small = real.filter(({ people }) => people < MIN);
  while (small.length > 0 && small.reduce((sum, { people }) => sum + people, 0) < MIN) {
    const next = big.shift();
    if (!next) return [];
    small.push(next);
  }
  return [...big.reverse(), ...(small.length ? [small.length === 1 ? small[0] : together(small, 'Smaller groups together')] : [])];
}

/** The whole, and the groups that make it up, each safe to show beside the others. Null when there are too few people at all. */
export function protect(groups: readonly Counted[]): { all: SafeGroup; groups: SafeGroup[] } | null {
  const merged = mergeSmall(groups);
  if (merged.length === 0) return null;
  const whole = together(merged, 'Everyone');
  if (whole.people < ENOUGH) return null;
  const safe = ({ key, label, people, done }: Counted): SafeGroup => ({ key, label, people, shares: Object.fromEntries(Object.entries(done).map(([step, count]) => [step, shown(count, people)])) });
  const rows = merged.map(safe);
  for (const step of Object.keys(whole.done)) {
    const worded = rows.filter((row) => typeof row.shares[step] !== 'number');
    if (worded.length !== 1) continue;
    const next = rows.filter((row) => row !== worded[0]).sort((a, b) => a.people - b.people)[0];
    if (next) next.shares[step] = 'held';
  }
  return { all: safe(whole), groups: rows.length > 1 ? rows : [] };
}
