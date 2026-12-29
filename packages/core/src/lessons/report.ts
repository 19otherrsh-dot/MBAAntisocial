import CollegeUnit, { type ICollegeUnit } from '../models/CollegeUnit';
import { lessonName, unitName } from './college';
import { EVERY_UNIT, itemsOf, keyOf } from './course';
import { asNumber, statsAt, type RightShare } from './figures';
import { ENOUGH_PEOPLE } from './limits';
import type { Item, Unit } from './types';
import { LIMITS } from './write';

const HARDEST = 8;
const MOST_LESSONS = 12;
/** More than this got it right: hardly hard. */
const HARD = 70;

const questionOf = (item: Item): string => (item.kind === 'judge' ? `True or false: ${item.say}` : item.kind === 'fill' ? item.text : item.ask);
const answerOf = (item: Item): string => {
  if (item.kind === 'judge') return item.so ? 'It is true' : 'It is false';
  if (item.kind === 'order') return item.steps.join(', then ');
  return item.kind === 'match' ? item.pairs.map(([left, right]) => `${left}: ${right}`).join('; ') : item.options[0];
};

export interface LearningReport {
  hardest: Array<{ ref: string; question: string; answer: string; lesson: string; share: RightShare }>;
  lessons: Array<{ id: string; title: string; unit: string; people: number }>;
}
/** What a college's students have done and found hard, in our lessons and its own. A lesson too few have done is left out whole. */
export async function learningReport(campus: string): Promise<LearningReport> {
  const [stats, written] = await Promise.all([statsAt(campus), CollegeUnit.find({ campus }).limit(LIMITS.units).lean<ICollegeUnit[]>()]);
  const theirs: Unit[] = written.map((unit) => ({ id: unitName(unit), title: unit.title, about: unit.about, lessons: unit.lessons.map((lesson) => ({ id: lessonName(unit, lesson), title: lesson.title, exercises: lesson.exercises })) }));
  const done = [...theirs, ...EVERY_UNIT].flatMap((unit) => unit.lessons.flatMap((lesson) => {
    const figures = stats.get(lesson.id);
    return figures && figures.people >= ENOUGH_PEOPLE ? [{ unit, lesson, figures }] : [];
  }));
  const asked = done.flatMap(({ lesson, figures }) => itemsOf(lesson).map((item) => ({
    ref: item.ref, question: questionOf(item), answer: answerOf(item), lesson: lesson.title,
    // Not in the counts at all: nobody had it right.
    share: figures.right[keyOf(item.ref)] ?? ('nearly_none' as const),
  })));
  return {
    hardest: asked.filter(({ share }) => asNumber(share) <= HARD).sort((a, b) => asNumber(a.share) - asNumber(b.share)).slice(0, HARDEST),
    lessons: done.map(({ unit, lesson, figures }) => ({ id: lesson.id, title: lesson.title, unit: unit.title, people: figures.people })).sort((a, b) => b.people - a.people).slice(0, MOST_LESSONS),
  };
}
