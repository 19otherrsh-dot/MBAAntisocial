import type { Types } from 'mongoose';
import { appUrl } from '../app-url';
import type { CalendarEvent } from '../calendar';
import type { IAlumniEvent, IEventBooking } from '../models/AlumniEvent';
import { notify, type NotifyInput } from '../notifications';
import { whenThere } from './when';
import { formatDateTime } from '../utils';

/** What people are told about events they are going to. */
export const eventPath = (id: unknown) => `/events/${String(id)}`;

export const calendarFor = (event: IAlumniEvent, cancelled = false): CalendarEvent => ({
  uid: `event-${String(event._id)}@mbaantisocial`, sequence: event.revision + (cancelled ? 1 : 0), cancelled,
  title: event.title, description: event.link ? `Join: ${event.link}` : 'Your ticket is in the app.', location: [event.venue, event.city].filter(Boolean).join(', ') || undefined,
  url: appUrl('alumni', eventPath(event._id)), startTime: event.startsAt, endTime: event.endsAt,
});

type Words = Pick<NotifyInput, 'title' | 'body'> & { calendar?: CalendarEvent };
const when = (event: IAlumniEvent) => [whenThere(event), event.venue].filter(Boolean).join(', ');

export const NOTICES = {
  confirmed: (event, { people }) => ({
    title: `You are going to ${event.title}`,
    body: `${when(event)}.${people.length > 1 ? ` ${people.length} tickets.` : ''} Show the QR code at the door.`, calendar: calendarFor(event),
  }),
  offered: (event, { heldUntil }) => ({
    title: `A place has come up at ${event.title}`,
    body: `It is yours if you pay by ${formatDateTime(heldUntil!)}. After that it goes to the next person.`,
  }),
  lapsed: (event) => ({ title: `Your place at ${event.title} has gone to someone else`, body: 'It was not paid for in time. You can still join the waiting list.' }),
  moved: (event) => ({ title: `Change to ${event.title}`, body: `It is now ${when(event)}.`, calendar: calendarFor(event) }),
  cancelled: (event, { amount }) => ({
    title: `${event.title} is not going ahead`, body: amount ? 'Your money is on its way back, to however you paid.' : 'The organisers have cancelled it.', calendar: calendarFor(event, true),
  }),
  removed: (event) => ({ title: `Your ticket for ${event.title} was cancelled`, body: 'The organisers did this. Ask your alumni office if you were not expecting it.', calendar: calendarFor(event, true) }),
  tooLate: (event) => ({ title: `Your payment for ${event.title} arrived too late`, body: 'The places had gone by then. All of it is on its way back to you.' }),
  tomorrow: (event) => ({ title: `Tomorrow: ${event.title}`, body: `${when(event)}. Your ticket is in the app.` }),
} as const satisfies Record<string, (event: IAlumniEvent, booking: Pick<IEventBooking, 'people' | 'amount' | 'heldUntil'>) => Words>;
export type NoticeId = keyof typeof NOTICES;

export const noticeFor = (id: NoticeId, event: IAlumniEvent, booking: IEventBooking, user: Types.ObjectId): NotifyInput => ({
  user, kind: 'event', app: 'alumni', href: eventPath(event._id), entityType: 'event', entity: event._id, ...NOTICES[id](event, booking),
});

/** Never fails whatever prompted it: a ticket is no less bought because an email bounced. */
export async function tell(id: NoticeId, event: IAlumniEvent, booking: IEventBooking): Promise<void> {
  if (!booking.user) return;
  await notify(noticeFor(id, event, booking, booking.user)).catch((error) => console.error('[events] notice failed:', error));
}
