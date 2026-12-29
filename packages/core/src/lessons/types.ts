/**
 * What a lesson is made of. Wherever there is something to choose from, the
 * right one is written first, and the page mixes them up. No server code here:
 * the page marks as someone goes, so that a lesson once opened needs no signal.
 */
interface Explained {
  /** Said once it is answered, right or wrong. */
  why: string;
  /** What it is known by in its lesson. One of ours goes by its place. */
  key?: string;
}
export interface Choose extends Explained { kind: 'choose'; ask: string; options: readonly string[] }
/** Something said, which is so or is not. */
export interface Judge extends Explained { kind: 'judge'; say: string; so: boolean }
/** A sentence with one gap, written as ___. */
export interface Fill extends Explained { kind: 'fill'; text: string; options: readonly string[] }
export interface Match extends Explained { kind: 'match'; ask: string; pairs: ReadonlyArray<readonly [string, string]> }
/** Steps, written in the right order. */
export interface Order extends Explained { kind: 'order'; ask: string; steps: readonly string[] }
export type Exercise = Choose | Judge | Fill | Match | Order;

export interface Lesson { id: string; title: string; exercises: readonly Exercise[] }
export interface Unit {
  id: string;
  title: string;
  about: string;
  lessons: readonly Lesson[];
  /** Written by the college itself. */
  own?: boolean;
}

export const GAP = '___';

export const choose = (ask: string, options: readonly string[], why: string): Choose => ({ kind: 'choose', ask, options, why });
export const judge = (say: string, so: boolean, why: string): Judge => ({ kind: 'judge', say, so, why });
export const fill = (text: string, options: readonly string[], why: string): Fill => ({ kind: 'fill', text, options, why });
export const match = (ask: string, pairs: Match['pairs'], why = ''): Match => ({ kind: 'match', ask, pairs, why });
export const order = (ask: string, steps: readonly string[], why = ''): Order => ({ kind: 'order', ask, steps, why });
export const lesson = (id: string, title: string, ...exercises: Exercise[]): Lesson => ({ id, title, exercises });
export const unit = (id: string, title: string, about: string, ...lessons: Lesson[]): Unit => ({ id, title, about, lessons });

/** One exercise, and the name it goes by: its lesson and its place there. */
export type Item = Exercise & { ref: string };
