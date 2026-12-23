import { z } from 'zod';
import { audienceLabel, parseAudience } from '../alumni/audiences';
import { ApiError } from '../api/errors';
import { pageMeta, paginate, paginationSchema } from '../api/handler';
import { isCurrentMember } from '../dues/standing';
import { AlumniEvent, EventBooking, type AnyId, type IAlumniEvent, type IEventBooking } from '../models/AlumniEvent';
import { invoicesFor } from '../payments/invoices';
import { refundsNow } from './booking';
import { ticketCode } from './checkin';
import { chapterNames } from './manage';
import { openTo, type Visitor } from './people';

/** What people see of events. */
const LOW = 20;

const cardFor = (event: IAlumniEvent, names: Map<string, string>, mine?: Pick<IEventBooking, 'status'>) => {
  const prices = event.ticketTypes.filter((type) => type.who === 'alum').map((type) => type.price);
  return {
    id: String(event._id), title: event.title, kind: event.kind, startsAt: event.startsAt, endsAt: event.endsAt, venue: event.venue, city: event.city, online: Boolean(event.link),
    chapter: event.chapter ? (names.get(String(event.chapter)) ?? '') : '', cancelled: event.status === 'cancelled', from: Math.min(...prices), to: Math.max(...prices),
    full: event.taken >= event.capacity, mine: mine?.status ?? null,
  };
};
export type EventCard = ReturnType<typeof cardFor>;

export const eventsQuery = paginationSchema.extend({ when: z.enum(['ahead', 'past', 'mine']).default('ahead') });

export async function listEvents(visitor: Visitor, { when, page, limit }: z.infer<typeof eventsQuery>, now = new Date()): Promise<{ events: EventCard[]; pagination: ReturnType<typeof pageMeta> }> {
  const { id: user, campus } = visitor.actor;
  const where =
    when === 'mine'
      ? { campus, endsAt: { $gt: now }, _id: { $in: await EventBooking.find({ user, campus, live: true }).distinct('event') } }
      : { ...openTo(visitor), status: 'published' as const, endsAt: when === 'ahead' ? { $gt: now } : { $lte: now } };
  const [events, total] = await Promise.all([
    AlumniEvent.find(where).sort({ startsAt: when === 'past' ? -1 : 1 }).skip(paginate({ page, limit }).skip).limit(limit).lean<IAlumniEvent[]>(), AlumniEvent.countDocuments(where),
  ]);
  const [names, bookings] = await Promise.all([
    chapterNames(campus, events.map((event) => event.chapter)), EventBooking.find({ user, live: true, event: { $in: events.map((event) => event._id) } }).select('event status').lean(),
  ]);
  const mine = new Map(bookings.map((booking) => [String(booking.event), booking]));
  return { events: events.map((event) => cardFor(event, names, mine.get(String(event._id)))), pagination: pageMeta({ page, limit }, total) };
}

/** Their latest booking for an event, if it still says anything worth knowing. */
const bookingOf = async (visitor: Visitor, eventId: AnyId) =>
  (await EventBooking.findOne({ event: eventId, user: visitor.actor.id, live: true }).lean<IEventBooking>()) ??
  (await EventBooking.findOne({ event: eventId, user: visitor.actor.id }).sort({ createdAt: -1 }).lean<IEventBooking>());

async function visible(visitor: Visitor, id: string) {
  const [event, booking] = await Promise.all([AlumniEvent.findOne({ _id: id, campus: visitor.actor.campus }).lean<IAlumniEvent>(), bookingOf(visitor, id)]);
  const open = event?.status === 'published' && (await AlumniEvent.exists({ _id: id, ...openTo(visitor) }));
  // Whoever booked can still look, even if it was called off or they have since left the chapter.
  if (!event || (!open && !booking)) throw ApiError.notFound('That event is no longer here.');
  return { event, booking, open: Boolean(open) };
}

export async function readEvent(visitor: Visitor, id: string, now = new Date()) {
  const { event, booking, open } = await visible(visitor, id);
  const named = event.audiences.map((audience) => parseAudience(audience)).filter((audience) => audience?.kind === 'chapter').map((audience) => audience!.value);
  const [names, member, invoices] = await Promise.all([
    chapterNames(event.campus, [...named, ...(event.chapter ? [event.chapter] : [])]), isCurrentMember(event.campus, visitor.actor.id), booking?.payment ? invoicesFor([booking.payment]) : [],
  ]);
  const left = Math.max(0, event.capacity - event.taken);
  const confirmed = booking?.status === 'confirmed';
  return {
    ...cardFor(event, names, booking?.live ? booking : undefined), about: event.about, audience: event.audiences.map((audience) => audienceLabel(audience, (chapter) => names.get(chapter) ?? 'A chapter')).join(', '),
    link: confirmed && event.status === 'published' ? event.link : '', maxGuests: event.maxGuests, closesAt: event.closesAt, refundUntil: event.refundUntil ?? null,
    canBook: open && event.closesAt > now, started: event.startsAt <= now, over: event.endsAt <= now, left: left <= LOW ? left : null, member,
    tickets: event.ticketTypes.map((type) => ({
      id: String(type._id), name: type.name, who: type.who, price: type.who === 'alum' && member ? (type.memberPrice ?? type.price) : type.price, fullPrice: type.price,
      memberPrice: type.memberPrice ?? null, gone: type.limit > 0 && type.taken >= type.limit,
    })),
    booking: booking && {
      id: String(booking._id), status: booking.status, amount: booking.amount, heldUntil: booking.heldUntil ?? null, offered: booking.offered, refundable: booking.amount > 0 && refundsNow(event, now),
      people: booking.people.map((person) => ({ id: String(person._id), name: person.name, guest: person.guest, type: person.typeName, inAt: person.inAt ?? null })),
      invoices: invoices.map((invoice) => ({ id: String(invoice._id), number: invoice.number, kind: invoice.kind })),
    },
  };
}
export type EventView = Awaited<ReturnType<typeof readEvent>>;

/** What to show at the door: one code for each person. */
export async function readTickets(visitor: Visitor, id: string) {
  const { event, booking } = await visible(visitor, id);
  if (booking?.status !== 'confirmed' || event.status !== 'published') throw ApiError.notFound('You do not have a ticket for this.');
  return {
    title: event.title, startsAt: event.startsAt, endsAt: event.endsAt, venue: event.venue, city: event.city,
    people: booking.people.map((person) => ({ id: String(person._id), name: person.name, type: person.typeName, code: ticketCode(person._id) })),
  };
}
