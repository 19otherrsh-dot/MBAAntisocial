import { APP_TIME_ZONE } from '../time';
import { formatDateTime, formatTime } from '../utils';

const clock = (date: Date, timeZone?: string) => date.toLocaleString('en-GB', { timeZone });

/**
 * When something is, to someone deciding whether to be there. A place keeps its
 * own time, whoever is reading: a reunion at 7 in Pune is at 7 in Pune. Online
 * things are in the reader's time, which is when they will have to be awake.
 */
export function whenIs({ startsAt, endsAt, venue }: { startsAt: Date | string; endsAt: Date | string; venue: string }): string {
  const [start, end] = [new Date(startsAt), new Date(endsAt)];
  const away = Boolean(venue) && clock(start) !== clock(start, APP_TIME_ZONE);
  const zone = away ? APP_TIME_ZONE : undefined;
  const sameDay = start.toLocaleDateString('en-GB', { timeZone: zone }) === end.toLocaleDateString('en-GB', { timeZone: zone });
  return `${formatDateTime(start, zone).replace(/ GMT[+-][\d:]+$/, '')} to ${sameDay ? formatTime(end, zone) : formatDateTime(end, zone).replace(/ GMT[+-][\d:]+$/, '')}${away ? ', local time there' : ''}`;
}
