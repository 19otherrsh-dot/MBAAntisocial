import { endOfDay } from '@campus/core/time';

/**
 * A habit is written into the list two weeks ahead, once for every day. Only
 * the one that is due is something to do: the rest would bury the deadlines
 * between them, so they are neither shown nor counted until their day.
 */
export const isLaterRepeat = (task: { dueAt?: Date | string | null; recurrenceParent?: unknown }, now: Date = new Date()): boolean =>
  Boolean(task.recurrenceParent && task.dueAt && new Date(task.dueAt) > endOfDay(now));
