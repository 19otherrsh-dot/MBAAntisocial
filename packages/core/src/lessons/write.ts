import { z } from 'zod';
import { PORTAL_IDS } from '../portals';
import { GAP, type Exercise } from './types';

/**
 * What a question has to be, whoever writes it. Our own lessons are held to
 * this as well. The page uses it while someone writes, and the server when it
 * is saved.
 */
export const LIMITS = { units: 30, lessons: 10, questions: 20, options: 4, pairs: 6, steps: 6 } as const;
/** Fewer than this is not much of a lesson. */
export const LEAST_QUESTIONS = 3;

const text = (most: number, missing: string) => z.string().trim().min(1, missing).max(most, `Keep it under ${most} letters.`);
const apart = (all: readonly string[]): boolean => new Set(all.map((each) => each.toLowerCase())).size === all.length;
const DIFFERENT = 'Two of these are the same.';
const answer = text(120, 'Fill this in, or take it away.');

const why = z.string().trim().max(300, 'Keep it under 300 letters.').default('');
const options = z.array(answer).min(2, 'Give at least one wrong answer.').max(LIMITS.options).refine(apart, DIFFERENT);
/** What a question is known by inside its lesson, so that moving it about does not mix up who got it wrong. */
const key = z.string().regex(/^[a-z0-9]{1,12}$/).optional();

export const exerciseSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('choose'), key, ask: text(240, 'Write the question.'), options, why }),
  z.object({ kind: z.literal('judge'), key, say: text(240, 'Write something that is true, or is not.'), so: z.boolean(), why }),
  z.object({
    kind: z.literal('fill'), key, options, why,
    text: text(240, 'Write the sentence.').refine((said) => said.split(GAP).length === 2, `Put one gap in it, written as ${GAP}`),
  }),
  z.object({
    kind: z.literal('match'), key, ask: text(240, 'Say what to match.'), why,
    pairs: z.array(z.tuple([answer, answer])).min(3, 'Give at least three pairs.').max(LIMITS.pairs)
      .refine((pairs) => apart(pairs.map(([left]) => left)) && apart(pairs.map(([, right]) => right)), DIFFERENT),
  }),
  z.object({ kind: z.literal('order'), key, ask: text(240, 'Say what to put in order.'), steps: z.array(answer).min(3, 'Give at least three steps.').max(LIMITS.steps).refine(apart, DIFFERENT), why }),
]) satisfies z.ZodType<Exercise>;

export const lessonSchema = z.object({ title: text(60, 'Give the lesson a name.'), exercises: z.array(exerciseSchema).max(LIMITS.questions, `A lesson holds ${LIMITS.questions} questions. Start another.`) });
export type LessonInput = z.infer<typeof lessonSchema>;
export const unitSchema = z.object({
  title: text(60, 'Give the unit a name.'), about: z.string().trim().max(100).default(''),
  /** The fields it is for. None means everyone. */
  portals: z.array(z.enum(PORTAL_IDS)).max(PORTAL_IDS.length).default([]),
});
export type UnitInput = z.infer<typeof unitSchema>;

export interface Pasted { questions: LessonInput['exercises']; trouble: Array<{ line: number; why: string }> }
/**
 * Questions from a spreadsheet: question, right answer, wrong ones, and why.
 * Copied out of Excel, the columns arrive with tabs between them. Typed by
 * hand, a bar does. A statement followed by true or false is one to judge.
 */
export function fromLines(pasted: string): Pasted {
  const result: Pasted = { questions: [], trouble: [] };
  pasted.split(/\r?\n/).forEach((raw, index) => {
    if (!raw.trim()) return;
    const [ask = '', right = '', ...rest] = raw.split(raw.includes('\t') ? '\t' : '|').map((cell) => cell.trim());
    const judged = /^(true|false)$/i.test(right) && !/^(true|false)$/i.test(rest[0] ?? '');
    const draft = judged
      ? { kind: 'judge', say: ask, so: /^true$/i.test(right), why: rest.find(Boolean) ?? '' }
      : { kind: ask.includes(GAP) ? 'fill' : 'choose', ...(ask.includes(GAP) ? { text: ask } : { ask }), options: [right, ...rest.slice(0, LIMITS.options - 1)].filter(Boolean), why: rest[LIMITS.options - 1] ?? '' };
    const read = exerciseSchema.safeParse(draft);
    if (read.success) result.questions.push(read.data);
    else result.trouble.push({ line: index + 1, why: right ? read.error.issues[0].message : 'There is no answer in the second column.' });
  });
  return result;
}
