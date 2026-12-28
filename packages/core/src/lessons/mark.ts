import type { Exercise } from './types';

/**
 * What someone answered: the place of what they chose, yes or no, the steps in
 * the order they put them, or every pair they tried. Places are as written in
 * the lesson, not as mixed up on the screen.
 */
export type Answer = number | boolean | number[] | Array<[number, number]>;

const isPairs = (answer: Answer): answer is Array<[number, number]> => Array.isArray(answer) && Array.isArray(answer[0]);

/** Whether that is right. The page and the server both ask this, so they cannot disagree. */
export function isRight(exercise: Exercise, answer: Answer): boolean {
  switch (exercise.kind) {
    case 'choose':
    case 'fill':
      return answer === 0;
    case 'judge':
      return answer === exercise.so;
    case 'order':
      return Array.isArray(answer) && !isPairs(answer) && answer.length === exercise.steps.length && answer.every((place, index) => place === index);
    case 'match':
      // Every pair found, and none tried that was not one.
      return isPairs(answer) && answer.every(([left, right]) => left === right) && new Set(answer.map(([left]) => left)).size === exercise.pairs.length;
  }
}

/** Three for no mistakes, two for a couple, one for getting to the end. */
export const starsFor = (wrong: number): 1 | 2 | 3 => (wrong === 0 ? 3 : wrong <= 2 ? 2 : 1);
export const MOST_STARS = 3;
