import { ENOUGH_PEOPLE } from './limits';
import LessonStat, { type ILessonStat } from '../models/LessonStat';

/** How lessons go at a college, counted as they are finished. Only ever as groups: see `shareOf`. */

/** Counts someone's first go at a lesson. Later ones say how well they revise, not how hard it is. */
export async function countLesson(campus: string, lesson: string, marked: ReadonlyArray<{ key: string; right: boolean }>): Promise<void> {
  const right = Object.fromEntries(marked.filter((each) => each.right).map(({ key }) => [`right.${key}`, 1]));
  const count = () => LessonStat.updateOne({ campus, lesson }, { $inc: { people: 1, ...right } }, { upsert: true });
  await count().catch((error: { code?: number }) => { if (error.code !== 11000) throw error; return count(); });
}

const EDGE = 10;
/**
 * What share had it right the first time, to the nearest ten. Nothing for a
 * small group, and "nearly all" or "nearly none" at the ends, since exactly
 * all of them is something about each of them.
 */
export type RightShare = number | 'nearly_all' | 'nearly_none' | null;
export function shareOf(right: number, people: number): RightShare {
  if (people < ENOUGH_PEOPLE) return null;
  const share = Math.round((right / people) * 10) * 10;
  return share > 100 - EDGE ? 'nearly_all' : share < EDGE ? 'nearly_none' : share;
}
/** To compare them by. */
export const asNumber = (share: RightShare): number => (share === 'nearly_all' ? 100 : share === 'nearly_none' ? 0 : (share ?? 100));

export interface LessonFigures {
  people: number;
  /** By question. Empty while too few have done it. */
  right: Record<string, RightShare>;
}
const shape = ({ people, right }: Pick<ILessonStat, 'people' | 'right'>): LessonFigures => ({
  people, right: people < ENOUGH_PEOPLE ? {} : Object.fromEntries(Object.entries(right).map(([key, count]) => [key, shareOf(count, people)])),
});

export async function statsFor(campus: string, lessons: readonly string[]): Promise<Map<string, LessonFigures>> {
  if (lessons.length === 0) return new Map();
  const rows = await LessonStat.find({ campus, lesson: { $in: lessons } }).lean<ILessonStat[]>();
  return new Map(rows.map((row) => [row.lesson, shape(row)]));
}
/** Every lesson anyone at a college has done. A row for each lesson, however many people there are. */
export async function statsAt(campus: string): Promise<Map<string, LessonFigures>> {
  const rows = await LessonStat.find({ campus }).limit(1_000).lean<ILessonStat[]>();
  return new Map(rows.map((row) => [row.lesson, shape(row)]));
}
