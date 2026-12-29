import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import type { Actor } from '../api/handler';
import { ApiError } from '../api/errors';
import { recordAudit } from '../audit';
import { A_MINUTE, forget, remember } from '../cache';
import CollegeUnit, { type CollegeLesson, type ICollegeUnit } from '../models/CollegeUnit';
import type { PortalId } from '../portals';
import { statsFor, type LessonFigures } from './figures';
import type { Unit } from './types';
import { LEAST_QUESTIONS, LIMITS, type LessonInput, type UnitInput } from './write';

/** Lessons a college writes for itself: writing them, and putting them on its students' path. */
type Writer = Pick<Actor, 'id' | 'campus' | 'name' | 'role'>;

const OWN = 'own';
export const unitName = (unit: { _id: unknown }): string => `${OWN}-${String(unit._id)}`;
export const lessonName = (unit: { _id: unknown }, lesson: Pick<CollegeLesson, 'key'>): string => `${unitName(unit)}-${lesson.key}`;
const newKey = () => randomBytes(4).toString('hex');
const cacheKey = (campus: string) => `college-lessons:${campus}`;

const ready = ({ exercises }: Pick<CollegeLesson, 'exercises'>): boolean => exercises.length >= LEAST_QUESTIONS;

/** What a college's students find at the start of their path. Unfinished lessons stay back, even in a unit that is out. */
export async function collegeUnits(campus: string, portal: PortalId): Promise<Unit[]> {
  const live = await remember(cacheKey(campus), A_MINUTE, () => CollegeUnit.find({ campus, live: true }).sort({ _id: 1 }).limit(LIMITS.units).lean<ICollegeUnit[]>());
  return live.filter(({ portals }) => portals.length === 0 || portals.includes(portal)).flatMap((unit) => {
    const lessons = unit.lessons.filter(ready).map((lesson) => ({ id: lessonName(unit, lesson), title: lesson.title, exercises: lesson.exercises }));
    return lessons.length ? [{ id: unitName(unit), title: unit.title, about: unit.about, lessons, own: true }] : [];
  });
}

const NO_UNIT = () => ApiError.notFound('That unit does not exist.');
const NO_LESSON = () => ApiError.notFound('That lesson does not exist.');
const own = ({ campus }: Pick<Writer, 'campus'>, id: string) => ({ _id: id, campus });
const audit = (by: Writer, action: 'lessons.published' | 'lessons.withdrawn' | 'lessons.deleted', unit: Pick<ICollegeUnit, '_id' | 'title'>) =>
  recordAudit({ actor: by, action, target: { type: 'lessons', id: String(unit._id), label: unit.title } });

export async function writtenAt(campus: string) {
  const units = await CollegeUnit.find({ campus }).sort({ _id: 1 }).limit(LIMITS.units).lean<ICollegeUnit[]>();
  const figures = await statsFor(campus, units.flatMap((unit) => unit.lessons.map((lesson) => lessonName(unit, lesson))));
  return units.map((unit) => ({
    _id: String(unit._id), title: unit.title, about: unit.about, portals: unit.portals, live: unit.live, updatedAt: unit.updatedAt,
    lessons: unit.lessons.map((lesson) => ({ key: lesson.key, title: lesson.title, questions: lesson.exercises.length, ready: ready(lesson), people: figures.get(lessonName(unit, lesson))?.people ?? 0 })),
  }));
}
export type WrittenUnit = Awaited<ReturnType<typeof writtenAt>>[number];

export async function unitPage(campus: string, id: string) {
  const unit = await CollegeUnit.findOne(own({ campus }, id)).lean<ICollegeUnit>();
  if (!unit) throw NO_UNIT();
  const figures = await statsFor(campus, unit.lessons.map((lesson) => lessonName(unit, lesson)));
  return {
    _id: String(unit._id), title: unit.title, about: unit.about, portals: unit.portals, live: unit.live,
    lessons: unit.lessons.map((lesson) => ({ ...lesson, ready: ready(lesson), figures: figures.get(lessonName(unit, lesson)) ?? null satisfies LessonFigures | null })),
  };
}
export type UnitPage = Awaited<ReturnType<typeof unitPage>>;

export async function createUnit(by: Writer, input: UnitInput): Promise<{ id: string }> {
  if ((await CollegeUnit.countDocuments({ campus: by.campus })) >= LIMITS.units) throw ApiError.conflict(`A college can have ${LIMITS.units} units. Delete one first.`);
  return { id: String((await CollegeUnit.create({ ...input, campus: by.campus }))._id) };
}
export async function changeUnit(by: Writer, id: string, input: UnitInput): Promise<void> {
  const { matchedCount } = await CollegeUnit.updateOne(own(by, id), { $set: input });
  if (!matchedCount) throw NO_UNIT();
  forget(cacheKey(by.campus));
}
export async function publish(by: Writer, id: string, live: boolean): Promise<void> {
  const unit = await CollegeUnit.findOne(own(by, id)).lean<ICollegeUnit>();
  if (!unit) throw NO_UNIT();
  if (live && !unit.lessons.some(ready)) throw ApiError.conflict(`Finish a lesson first. It needs at least ${LEAST_QUESTIONS} questions.`);
  if (unit.live === live) return;
  await CollegeUnit.updateOne(own(by, id), { $set: { live } });
  forget(cacheKey(by.campus));
  await audit(by, live ? 'lessons.published' : 'lessons.withdrawn', unit);
}
export async function deleteUnit(by: Writer, id: string): Promise<void> {
  const unit = await CollegeUnit.findOneAndDelete(own(by, id)).lean<ICollegeUnit>();
  if (!unit) throw NO_UNIT();
  forget(cacheKey(by.campus));
  await audit(by, 'lessons.deleted', unit);
}

export async function addLesson(by: Writer, id: string, { title }: Pick<LessonInput, 'title'>): Promise<{ key: string }> {
  const key = newKey();
  // Takes the room and checks that it is there in one step.
  const { matchedCount } = await CollegeUnit.updateOne({ ...own(by, id), [`lessons.${LIMITS.lessons - 1}`]: { $exists: false } }, { $push: { lessons: { key, title, exercises: [] } } });
  if (matchedCount) return { key };
  if (await CollegeUnit.exists(own(by, id))) throw ApiError.conflict(`A unit holds ${LIMITS.lessons} lessons. Start another.`);
  throw NO_UNIT();
}
/** Saves one lesson whole. Two people working on different lessons do not get in each other's way. */
export async function saveLesson(by: Writer, id: string, key: string, { title, exercises }: LessonInput): Promise<void> {
  const taken = new Set<string>();
  const named = exercises.map((exercise) => {
    const name = exercise.key && !taken.has(exercise.key) ? exercise.key : newKey();
    taken.add(name);
    return { ...exercise, key: name };
  });
  const { matchedCount } = await CollegeUnit.updateOne({ ...own(by, id), 'lessons.key': key }, { $set: { 'lessons.$.title': title, 'lessons.$.exercises': named } });
  if (!matchedCount) throw NO_LESSON();
  forget(cacheKey(by.campus));
}
export async function deleteLesson(by: Writer, id: string, key: string): Promise<void> {
  const { modifiedCount } = await CollegeUnit.updateOne({ ...own(by, id), 'lessons.key': key }, { $pull: { lessons: { key } } });
  if (!modifiedCount) throw NO_LESSON();
  forget(cacheKey(by.campus));
}
export const orderSchema = z.object({ order: z.array(z.string().max(12)).max(LIMITS.lessons) });
/** Puts the lessons in this order. One that was added meanwhile goes to the end. */
export async function orderLessons(by: Writer, id: string, { order }: z.infer<typeof orderSchema>): Promise<void> {
  const unit = await CollegeUnit.findOne(own(by, id)).select('lessons updatedAt').lean<ICollegeUnit>();
  if (!unit) throw NO_UNIT();
  const placeOf = ({ key }: CollegeLesson) => { const place = order.indexOf(key); return place < 0 ? order.length : place; };
  const lessons = [...unit.lessons].sort((a, b) => placeOf(a) - placeOf(b));
  // Only as it was read. Otherwise somebody's save in between would be undone.
  const { matchedCount } = await CollegeUnit.updateOne({ ...own(by, id), updatedAt: unit.updatedAt }, { $set: { lessons } });
  if (!matchedCount) throw ApiError.conflict('Someone else changed this just now. Load the page again.');
  forget(cacheKey(by.campus));
}
