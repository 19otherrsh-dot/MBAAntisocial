import { Types } from 'mongoose';
import { z } from 'zod';
import type { Actor } from '../api/handler';
import { ApiError } from '../api/errors';
import LessonProgress, { type ILessonProgress } from '../models/LessonProgress';
import { dayKey } from '../time';
import { STAFF_ROLES } from '../constants';
import { collegeUnits } from './college';
import { courseOf, itemAt, itemsOf, keyOf, lessonOf, REVIEW_LENGTH, reviewOf } from './course';
import { countLesson } from './figures';
import { isRight, starsFor, type Answer } from './mark';
import { MISTAKES } from './names';
import type { Item, Unit } from './types';

type Who = Pick<Actor, 'id' | 'portal' | 'campus' | 'role'>;
type Kept = Pick<ILessonProgress, 'lesson' | 'stars' | 'missed'>;

/** Done; the one to do now; free to start; or waiting for the one before it. */
export type StopState = 'done' | 'next' | 'open' | 'locked';
export interface Stop { id: string; title: string; stars: number; state: StopState; review?: boolean }
export interface CourseUnit { id: string; title: string; about: string; stops: Stop[]; own?: boolean }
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

/** Everything someone learns from: what their college wrote, then what we did. */
async function unitsFor({ campus, portal }: Who): Promise<readonly Unit[]> {
  return [...(await collegeUnits(campus, portal)), ...courseOf(portal)];
}
/** Finds a question by its name, among theirs and then among all of ours, since someone may have changed field. */
function finder(units: readonly Unit[]): (ref: string) => Item | null {
  const theirs = new Map(units.filter(({ own }) => own).flatMap(({ lessons }) => lessons.flatMap(itemsOf)).map((item) => [item.ref, item]));
  return (ref) => theirs.get(ref) ?? itemAt(ref);
}
/** What is waiting to be put right. A question that was taken away is not. */
const missedIn = (rows: readonly Kept[], item: (ref: string) => Item | null): Item[] => rows.flatMap(({ missed }) => missed).flatMap((ref) => item(ref) ?? []);

/** The way through one unit: its lessons in order, then a review of them where there is enough to review. */
const stopsOf = (unit: Unit) => [
  ...unit.lessons.map(({ id, title }) => ({ id, title, review: false })),
  ...(unit.lessons.length > 1 && unit.lessons.flatMap(({ exercises }) => exercises).length >= REVIEW_LENGTH ? [{ id: reviewOf(unit), title: 'Unit review', review: true }] : []),
];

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
    return { id: unit.id, title: unit.title, about: unit.about, stops, ...(unit.own ? { own: true } : {}) };
  });
  const all = laid.flatMap(({ stops }) => stops);
  return { units: laid, next, done: all.filter(({ state }) => state === 'done').length, total: all.length };
}

export async function course(who: Who): Promise<Course> {
  const [rows, units] = await Promise.all([kept(who), unitsFor(who)]);
  return { ...layOut(units, starsIn(rows)), mistakes: missedIn(rows, finder(units)).length };
}

/** The same few all day for one person, and different ones tomorrow. */
function spread(items: readonly Item[], seed: string, count: number): Item[] {
  const weigh = (ref: string) => { let sum = 2166136261; for (const letter of `${seed}:${ref}`) sum = Math.imul(sum ^ letter.charCodeAt(0), 16777619); return sum >>> 0; };
  return [...items].sort((a, b) => weigh(a.ref) - weigh(b.ref)).slice(0, count);
}

export interface LessonSheet { id: string; title: string; unit: string; items: Item[] }

/** Where a lesson or a review sits, and what can be asked in it. */
function find(units: readonly Unit[], id: string, rows: readonly Kept[]) {
  const unit = units.find((each) => stopsOf(each).some((stop) => stop.id === id));
  if (!unit) throw NO_LESSON();
  const stop = layOut([unit], starsIn(rows)).units[0].stops.find((each) => each.id === id)!;
  if (stop.state === 'locked') throw LOCKED();
  const items = unit.lessons.filter((lesson) => stop.review || lesson.id === id).flatMap(itemsOf);
  return { unit, stop, items };
}

export async function openLesson(who: Who, id: string): Promise<LessonSheet> {
  const [rows, units] = await Promise.all([kept(who), unitsFor(who)]);
  if (id === MISTAKES) return { id, title: 'Put your mistakes right', unit: '', items: missedIn(rows, finder(units)).slice(0, REVIEW_LENGTH) };
  const { unit, stop, items } = find(units, id, rows);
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
  const [rows, units] = await Promise.all([kept(who), unitsFor(who)]);
  const itemOf = finder(units);
  const allowed = new Set((id === MISTAKES ? missedIn(rows, itemOf) : find(units, id, rows).items).map(({ ref }) => ref));
  const given = new Map(answers.map(({ ref, answer }) => [ref, answer as Answer]));
  // Sent twice: the mistakes were put right the first time.
  if (id === MISTAKES && allowed.size === 0) return { right: given.size, asked: given.size, stars: 0, first: false };
  const isReview = units.some((unit) => reviewOf(unit) === id);
  const expected = id === MISTAKES ? 1 : isReview ? REVIEW_LENGTH : allowed.size;
  if (given.size !== answers.length || given.size < expected || (id !== MISTAKES && [...given.keys()].some((ref) => !allowed.has(ref)))) {
    throw ApiError.unprocessable('Some answers are missing. Start the lesson again.');
  }

  const marked = [...given].flatMap(([ref, answer]) => { const item = itemOf(ref); return item ? [{ ref, right: isRight(item, answer) }] : []; });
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
  const first = id !== MISTAKES && !(starsIn(rows).get(id) ?? 0);
  // Staff try things out. That says nothing about how a batch is doing.
  if (first && !isReview && !STAFF_ROLES.includes(who.role)) await countLesson(who.campus, id, marked.map(({ ref, right }) => ({ key: keyOf(ref), right })));
  return { right: marked.length - wrong, asked: marked.length, stars, first };
}
