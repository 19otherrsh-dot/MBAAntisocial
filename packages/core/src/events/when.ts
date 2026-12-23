import { APP_TIME_ZONE } from '../time';
import { formatDateTime, formatTime } from '../utils';

interface Timed {
  startsAt: Date | string;
  endsAt: Date | string;
  /** Empty for something that is only online. */
  venue: string;
}
const clock = (date: Date, timeZone?: string) => date.toLocaleString('en-GB', { timeZone });
const day = (date: Date, timeZone?: string) => date.toLocaleDateString('en-GB', { timeZone });
/** Without the zone after it: we say that once, in words. */
const at = (date: Date, zone?: string) => formatDateTime(date, zone).replace(/ [A-Z]{2,5}([+-][\d:]+)?$/, '');

function span({ startsAt, endsAt }: Timed, zone?: string): string {
  const [start, end] = [new Date(startsAt), new Date(endsAt)];
  return `${at(start, zone)} to ${day(start, zone) === day(end, zone) ? formatTime(end, zone) : at(end, zone)}`;
}

/**
 * When something is, in the browser of someone deciding whether to be there. A
 * place keeps its own time, whoever is reading: a reunion at 7 in Pune is at 7
 * in Pune. Online things are in the reader's time, when they have to be awake.
 */
export function whenIs(event: Timed): string {
  const start = new Date(event.startsAt);
  const away = Boolean(event.venue) && clock(start) !== clock(start, APP_TIME_ZONE);
  return away ? `${span(event, APP_TIME_ZONE)}, local time there` : span(event, Intl.DateTimeFormat().resolvedOptions().timeZone);
}

const zoneName = (date: Date) => new Intl.DateTimeFormat('en', { timeZone: APP_TIME_ZONE, timeZoneName: 'longGeneric' }).formatToParts(date).find(({ type }) => type === 'timeZoneName')!.value;

/** The same where nobody knows what time it is for the reader: in an email, or on a page made on the server. */
export const whenThere = (event: Timed): string => `${span(event, APP_TIME_ZONE)}${event.venue ? '' : `, ${zoneName(new Date(event.startsAt))}`}`;
