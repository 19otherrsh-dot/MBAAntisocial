import type { Answer } from '@campus/core/lessons/mark';
import type { Item } from '@campus/core/lessons/types';

/** One go through a lesson: what is left, what was said first, and how well it is going. */
export interface Run {
  /** What is still to come. The first is on screen. */
  queue: readonly Item[];
  total: number;
  /** The first answer to each, which is the one that counts. */
  firsts: ReadonlyMap<string, Answer>;
  inARow: number;
  bestRow: number;
  /** Goes up by one each time, so that an exercise that comes round again starts afresh. */
  turn: number;
}

export const begin = (items: readonly Item[]): Run => ({ queue: items, total: items.length, firsts: new Map(), inARow: 0, bestRow: 0, turn: 0 });

/** What follows an answer. One that was wrong goes to the back, and comes round until it is right. Pairs are all found by the end, so they do not. */
export function after(run: Run, answer: Answer, right: boolean): Run {
  const [item, ...rest] = run.queue;
  if (!item) return run;
  const inARow = right ? run.inARow + 1 : 0;
  return {
    ...run,
    queue: right || item.kind === 'match' ? rest : [...rest, item],
    firsts: run.firsts.has(item.ref) ? run.firsts : new Map(run.firsts).set(item.ref, answer),
    inARow, bestRow: Math.max(run.bestRow, inARow), turn: run.turn + 1,
  };
}

/** The places of so many things, mixed up. `never` keeps out one order: steps should not arrive already sorted. */
export function mixed(count: number, never?: 'sorted'): number[] {
  const places = Array.from({ length: count }, (_, index) => index);
  for (let last = count - 1; last > 0; last -= 1) {
    const pick = Math.floor(Math.random() * (last + 1));
    [places[last], places[pick]] = [places[pick], places[last]];
  }
  return never && places.every((place, index) => place === index) ? places.reverse() : places;
}
