import { startOfDay } from '../time';

/**
 * When a flashcard comes back. The better you knew it, the longer it waits;
 * forget it, and it starts again. A small version of the SM-2 method, which
 * most revision apps build on. Pure.
 */
export const GRADES = ['again', 'hard', 'good', 'easy'] as const;
export type Grade = (typeof GRADES)[number];
export const GRADE_META: Record<Grade, { label: string; hint: string }> = {
  again: { label: 'Forgot', hint: 'Show it again today' },
  hard: { label: 'Hard', hint: 'Got there, slowly' },
  good: { label: 'Knew it', hint: 'After a moment' },
  easy: { label: 'Easy', hint: 'At once' },
};

export interface Memory {
  /** Days until it is due after the last time. 0 while it is being learned. */
  interval: number;
  /** How fast the gaps grow. */
  ease: number;
  reps: number;
  lapses: number;
}
export const NEW_CARD: Memory = { interval: 0, ease: 2.5, reps: 0, lapses: 0 };

const SOON_MS = 10 * 60_000;
const [MIN_EASE, MAX_EASE, MAX_DAYS] = [1.3, 3, 365];
const FIRST: Record<Exclude<Grade, 'again'>, number> = { hard: 1, good: 2, easy: 4 };
const EASE_CHANGE: Record<Grade, number> = { again: -0.2, hard: -0.15, good: 0, easy: 0.15 };

export function review(memory: Memory, grade: Grade, now: Date): Memory & { due: Date } {
  const ease = Math.round(Math.min(MAX_EASE, Math.max(MIN_EASE, memory.ease + (memory.interval > 0 ? EASE_CHANGE[grade] : 0))) * 100) / 100;
  if (grade === 'again') return { interval: 0, ease, reps: memory.reps + 1, lapses: memory.lapses + (memory.interval > 0 ? 1 : 0), due: new Date(now.getTime() + SOON_MS) };
  const factor = grade === 'hard' ? 1.2 : grade === 'good' ? ease : ease * 1.3;
  // Always at least a day longer than last time, and longer for easy than for good.
  const grown = memory.interval === 0 ? FIRST[grade] : Math.max(Math.round(memory.interval * factor), memory.interval + (grade === 'easy' ? 2 : 1));
  const interval = Math.min(MAX_DAYS, grown);
  // From the start of that day, so a card seen late at night is there the next morning it is due.
  return { interval, ease, reps: memory.reps + 1, lapses: memory.lapses, due: startOfDay(now, interval) };
}

/** "in 10 min", "4 days": what each answer would mean, for the buttons. */
export function waits(memory: Memory, now: Date): Record<Grade, string> {
  return Object.fromEntries(GRADES.map((grade) => {
    const { interval } = review(memory, grade, now);
    const text = interval === 0 ? '10 min' : interval < 30 ? `${interval} day${interval === 1 ? '' : 's'}` : interval < 365 ? `${Math.round(interval / 30)} month${Math.round(interval / 30) === 1 ? '' : 's'}` : '1 year';
    return [grade, text];
  })) as Record<Grade, string>;
}
