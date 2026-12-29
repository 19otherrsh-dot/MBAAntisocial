import { ArrowDownUp, CheckCheck, Link2, ListChecks, TextCursorInput, type LucideIcon } from 'lucide-react';
import { GAP, type Exercise } from '@campus/core/lessons/types';
import type { LessonInput } from '@campus/core/lessons/write';

export type Question = LessonInput['exercises'][number];
export type Kind = Exercise['kind'];

/** Each kind of question: what it is called, what it is good for, and how an empty one looks. */
export const KINDS: Record<Kind, { label: string; hint: string; icon: LucideIcon; blank: () => Question }> = {
  choose: { label: 'Pick one', hint: 'A question, one right answer, and some that are not.', icon: ListChecks, blank: () => ({ kind: 'choose', ask: '', options: ['', '', ''], why: '' }) },
  judge: { label: 'True or false', hint: 'Good for something people often get wrong.', icon: CheckCheck, blank: () => ({ kind: 'judge', say: '', so: true, why: '' }) },
  fill: { label: 'Fill the gap', hint: 'One word left out of a sentence.', icon: TextCursorInput, blank: () => ({ kind: 'fill', text: '', options: ['', '', ''], why: '' }) },
  match: { label: 'Find the pairs', hint: 'Terms and meanings, causes and effects.', icon: Link2, blank: () => ({ kind: 'match', ask: '', pairs: [['', ''], ['', ''], ['', ''], ['', '']], why: '' }) },
  order: { label: 'Put in order', hint: 'Steps, dates, or smallest to largest.', icon: ArrowDownUp, blank: () => ({ kind: 'order', ask: '', steps: ['', '', '', ''], why: '' }) },
};

/** The question in one line, for the list. */
export const inShort = (question: Question): string => (question.kind === 'judge' ? question.say : question.kind === 'fill' ? question.text.replace(GAP, `[${question.options[0]}]`) : question.ask);
