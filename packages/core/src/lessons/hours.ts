/** The hours someone can ask to be reminded at, by the clock in India. Nobody is woken up for a lesson. */
export const EARLIEST_HOUR = 6;
export const LATEST_HOUR = 22;
export const REMINDER_HOURS: readonly number[] = Array.from({ length: LATEST_HOUR - EARLIEST_HOUR + 1 }, (_, index) => EARLIEST_HOUR + index);

/** "7 pm". */
export const sayHour = (hour: number): string => `${hour % 12 || 12} ${hour < 12 ? 'am' : 'pm'}`;
/** The hour nearest to now that can be picked: whoever has time now probably has it tomorrow. */
export const nearestHour = (hour: number): number => Math.min(Math.max(hour, EARLIEST_HOUR), LATEST_HOUR);
