import { Types } from 'mongoose';
import { z } from 'zod';
import type { Actor } from '../api/handler';
import { ApiError } from '../api/errors';
import LessonProgress, { type ILessonProgress } from '../models/LessonProgress';
import { dayKey } from '../time';
import { courseOf, itemAt, itemsOf, lessonOf, REVIEW_LENGTH, reviewOf } from './course';
import { isRight, starsFor, type Answer } from './mark';
import { MISTAKES } from './names';
import type { Item, Unit } from './types';

type Who = Pick<Actor, 'id' | 'portal'>;
type Kept = Pick<ILessonProgress, 'lesson' | 'stars' | 'missed'>;

/** Done; the one to do now; free to start; or waiting for the one before it. */
export type StopState = 'done' | 'next' | 'open' | 'locked';
export interface Stop { id: string; title: string; stars: number; state: StopState; review?: boolean }
export interface CourseUnit { id: string; title: string; about: string; stops: Stop[] }
export interface Course {
  units: CourseUnit[];
  /** What to do now. Null once everything is done. */
  next: { id: string; title: string; unit: string } | null;
  /** How many exercises are waiting to be put right. */
  mistakes: number;
  done: number;
  total: number;
}

const NO_LESSON = () => ApiError.notFound('That lesson does not exist.');
const LOCKED = () => ApiError.conflict('Finish the one before it first.');

/** Small: a line for each lesson they have done, and there are a few dozen. */
const kept = (who: Who): Promise<Kept[]> => LessonProgress.find({ user: who.id }).select('lesson stars missed').lean<Kept[]>();
const starsIn = (rows: readonly Kept[]) => new Map(rows.map(({ lesson, stars }) => [lesson, stars]));
const missedIn = (rows: readonly Kept[]): string[] => rows.flatMap(({ missed }) => missed).filter((ref) => itemAt(ref));

/** The way through one unit: its lessons in order, then a review of them. */
const stopsOf = (unit: Unit) => [...unit.lessons.map(({ id, title }) => ({ id, title, review: false })), { id: reviewOf(unit), title: 'Unit review', review: true }];

/** Every unit can be started at any time, so nobody sits through what they know. Inside one, each lesson opens the next. */
export function layOut(units: readonly Unit[], stars: ReadonlyMap<string, number>): Pick<Course, 'units' | 'next' | 'done' | 'total'> {
  let next: Course['next'] = null;
  const laid = units.map((unit) => {
    let open = true;
    const stops = stopsOf(unit).map(({ id, title, review }): Stop => {
      const earned = stars.get(id) ?? 0;
      const state: StopState = earned > 0 ? 'done' : !open ? 'locked' : next ? 'open' : 'next';
      if (state === 'next') next = { id, title, unit: unit.title };
      open = earned > 0;
      return { id, title, stars: earned, state, ...(review ? { review } : {}) };
    });
    return { id: unit.id, title: unit.title, about: unit.about, stops };
  });
  const all = laid.flatMap(({ stops }) => stops);
  return { units: laid, next, done: all.filter(({ state }) => state === 'done').length, total: all.length };
}

export async function course(who: Who): Promise<Course> {
  const rows = await kept(who);
  return { ...layOut(courseOf(who.portal), starsIn(rows)), mistakes: missedIn(rows).length };
}

/** The same few all day for one person, and different ones tomorrow. */
function spread(items: readonly Item[], seed: string, count: number): Item[] {
  const weigh = (ref: string) => { let sum = 2166136261; for (const letter of `${seed}:${ref}`) sum = Math.imul(sum ^ letter.charCodeAt(0), 16777619); return sum >>> 0; };
  return [...items].sort((a, b) => weigh(a.ref) - weigh(b.ref)).slice(0, count);
}

export interface LessonSheet { id: string; title: string; unit: string; items: Item[] }

/** Where a lesson or a review sits, and what can be asked in it. */
function find(who: Who, id: string, rows: readonly Kept[]) {
  const units = courseOf(who.portal);
  const unit = units.find((each) => stopsOf(each).some((stop) => stop.id === id));
  if (!unit) throw NO_LESSON();
  const stop = layOut([unit], starsIn(rows)).units[0].stops.find((each) => each.id === id)!;
  if (stop.state === 'locked') throw LOCKED();
  const items = unit.lessons.filter((lesson) => stop.review || lesson.id === id).flatMap(itemsOf);
  return { unit, stop, items };
}

export async function openLesson(who: Who, id: string): Promise<LessonSheet> {
  const rows = await kept(who);
  if (id === MISTAKES) {
    const items = missedIn(rows).slice(0, REVIEW_LENGTH).map((ref) => itemAt(ref)!);
    return { id, title: 'Put your mistakes right', unit: '', items };
  }
  const { unit, stop, items } = find(who, id, rows);
  return { id, title: stop.title, unit: unit.title, items: stop.review ? spread(items, `${who.id}:${dayKey()}`, REVIEW_LENGTH) : items };
}

const place = z.number().int().min(0).max(20);
/** The first answer given to each, in any order. */
export const finishSchema = z.object({
  answers: z.array(z.object({
    ref: z.string().max(60),
    answer: z.union([place, z.boolean(), z.array(place).max(12), z.array(z.tuple([place, place])).max(60)]),
  })).min(1).max(20),
});

export interface Finished { right: number; asked: number; stars: number; first: boolean }

/** Marks it again, and keeps what follows: the stars, and what to come back to. */
export async function finishLesson(who: Who, id: string, { answers }: z.infer<typeof finishSchema>): Promise<Finished> {
  const rows = await kept(who);
  const allowed = id === MISTAKES ? new Set(missedIn(rows)) : new Set(find(who, id, rows).items.map(({ ref }) => ref));
  const given = new Map(answers.map(({ ref, answer }) => [ref, answer as Answer]));
  // Sent twice: the mistakes were put right the first time.
  if (id === MISTAKES && allowed.size === 0) return { right: given.size, asked: given.size, stars: 0, first: false };
  const expected = id === MISTAKES ? 1 : Math.min(REVIEW_LENGTH, allowed.size);
  if (given.size !== answers.length || given.size < expected || (id !== MISTAKES && [...given.keys()].some((ref) => !allowed.has(ref)))) {
    throw ApiError.unprocessable('Some answers are missing. Start the lesson again.');
  }

  const marked = [...given].flatMap(([ref, answer]) => { const item = itemAt(ref); return item ? [{ ref, right: isRight(item, answer) }] : []; });
  const wrong = marked.filter((each) => !each.right).length;
  const stars = id === MISTAKES ? 0 : starsFor(wrong);
  const user = new Types.ObjectId(who.id);

  const touched = [...new Set(marked.map(({ ref }) => lessonOf(ref)))];
  const refs = (lesson: string, right: boolean) => marked.filter((each) => each.right === right && lessonOf(each.ref) === lesson).map(({ ref }) => ref);
  const writes = [
    ...(id === MISTAKES ? [] : [{ updateOne: { filter: { user, lesson: id }, update: { $max: { stars }, $inc: { times: 1 } }, upsert: true } }]),
    ...touched.flatMap((lesson) => {
      const [right, missed] = [refs(lesson, true), refs(lesson, false)];
      return [
        ...(right.length ? [{ updateOne: { filter: { user, lesson }, update: { $pull: { missed: { $in: right } } } } }] : []),
        ...(missed.length ? [{ updateOne: { filter: { user, lesson }, update: { $addToSet: { missed: { $each: missed } } }, upsert: true } }] : []),
      ];
    }),
  ];
  if (writes.length) await LessonProgress.bulkWrite(writes);
  return { right: marked.length - wrong, asked: marked.length, stars, first: id !== MISTAKES && !(starsIn(rows).get(id) ?? 0) };
}
