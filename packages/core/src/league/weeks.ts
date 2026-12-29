import { dayKey, startOfWeek } from '../time';

/** The name of a week: the Monday it began. */
export const weekOf = (date: Date = new Date()): string => dayKey(startOfWeek(date));
