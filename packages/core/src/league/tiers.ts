/**
 * The rungs of the league, and who moves between them. Pure.
 *
 * People are seated in tables of up to thirty from their own college, all on
 * the same rung. At the end of the week the top of each table goes up one.
 * Only a well-filled table sends anyone down, and only by one. A week off is
 * not a bad week: whoever earned nothing was at no table, and stays put.
 */
export const TIERS = [
  { name: 'Back Bench', tone: 'slate' }, { name: 'Middle Row', tone: 'teal' }, { name: 'Front Row', tone: 'blue' },
  { name: 'Merit List', tone: 'violet' }, { name: 'Dean’s List', tone: 'amber' }, { name: 'Hall of Fame', tone: 'rose' },
] as const;
export const TOP_TIER = TIERS.length - 1;

export const TABLE_SIZE = 30;
/** Less than this is a week with hardly anything in it, wherever it ranked. */
export const XP_TO_CLIMB = 50;
const MOST_CLIMB = 10;
const FALL = 5;
const FULL_ENOUGH = 20;

/** The top third goes up, and never more than ten. */
export const climbing = (people: number): number => Math.min(MOST_CLIMB, Math.ceil(people / 3));
export const falling = (people: number, tier: number): number => (tier > 0 && people >= FULL_ENOUGH ? FALL : 0);

export type Move = -1 | 0 | 1;
export function moveOf({ place, people, xp, tier }: { place: number; people: number; xp: number; tier: number }): Move {
  if (place <= climbing(people)) return xp >= XP_TO_CLIMB && tier < TOP_TIER ? 1 : 0;
  return place > people - falling(people, tier) ? -1 : 0;
}

/** Places, best first. The same XP is the same place, so nobody goes down over a tie. */
export const placesOf = (scores: readonly number[]): number[] => scores.map((xp) => scores.indexOf(xp) + 1);
