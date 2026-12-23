import { Types } from 'mongoose';
import { z } from 'zod';
import { parseAudience } from '../alumni/audiences';
import { containing } from '../alumni/criteria';
import { ApiError } from '../api/errors';
import { pageMeta, paginate, paginationSchema } from '../api/handler';
import { recordAudit } from '../audit';
import { enqueue, type JobHandler } from '../jobs/queue';
import { AlumniEvent, BOOKING_STATUSES, EVENT_KINDS, EventBooking, TICKET_FOR, type AnyId, type IAlumniEvent, type IEventBooking, type TicketType } from '../models/AlumniEvent';
import Chapter from '../models/Chapter';
import { Payment } from '../models/Payment';
import { assertCanSell } from '../payments/account';
import { GST_RATES, GST_STATES } from '../payments/gst';
import { httpsLink, objectId } from '../routes/schemas';
import { cancelForThem } from './booking';
import { tell } from './notices';
import { assertOffice, runBy, type Organiser } from './people';
import { promote } from './waitlist';

/** Setting up and running events. Everything here starts from `runBy`, so a chapter lead can only ever touch their own chapter's. */
const price = z.number().int().min(0).max(100_000_000).refine((value) => value === 0 || value >= 100, 'Free, or at least one rupee.');
const ticketSchema = z.object({
  /** Present for one that is already there. */
  id: objectId.optional(),
  name: z.string().trim().min(2, 'Give it a name.').max(60),
  who: z.enum(TICKET_FOR),
  price,
  memberPrice: price.nullish(),
  gstRate: z.number().refine((rate) => (GST_RATES as readonly number[]).includes(rate), 'Choose a rate.').default(0),
  limit: z.number().int().min(0).max(50_000).default(0),
});

export const eventSchema = z
  .object({
    title: z.string().trim().min(3, 'Give it a name.').max(120),
    kind: z.enum(EVENT_KINDS),
    about: z.string().trim().max(4000).default(''),
    startsAt: z.coerce.date(),
    endsAt: z.coerce.date(),
    venue: z.string().trim().max(200).default(''),
    city: z.string().trim().max(80).default(''),
    state: z.string().refine((value) => value === '' || value in GST_STATES, 'Choose a state.').default(''),
    link: httpsLink.or(z.literal('')).default(''),
    chapter: objectId.nullish(),
    audiences: z.array(z.string().max(60).refine((value) => parseAudience(value) !== null, 'Choose who it is for.')).min(1, 'Choose who it is for.').max(20),
    ticketTypes: z.array(ticketSchema).min(1, 'Add a ticket.').max(10),
    maxGuests: z.number().int().min(0).max(10).default(0),
    capacity: z.number().int().min(1, 'At least one.').max(50_000),
    closesAt: z.coerce.date(),
    refundUntil: z.coerce.date().nullish(),
  })
  .superRefine((event, check) => {
    const wrong = (path: string, message: string) => check.addIssue({ code: 'custom', path: [path], message });
    if (event.endsAt <= event.startsAt) wrong('endsAt', 'It has to end after it starts.');
    if (event.closesAt > event.endsAt) wrong('closesAt', 'Booking has to close before it ends.');
    if (event.refundUntil && event.refundUntil > event.startsAt) wrong('refundUntil', 'Refunds have to stop before it starts.');
    if (!event.venue && !event.link) wrong('venue', 'Say where it is, or add a link to join online.');
    if (!event.ticketTypes.some((type) => type.who === 'alum')) wrong('ticketTypes', 'Add a ticket for alumni.');
    if (event.maxGuests > 0 && !event.ticketTypes.some((type) => type.who === 'guest')) wrong('ticketTypes', 'Add a ticket for guests, or do not allow them.');
  });
export type EventInput = z.infer<typeof eventSchema>;

const isPaid = (types: readonly { price: number; memberPrice?: number | null }[]) => types.some((type) => type.price > 0 || (type.memberPrice ?? 0) > 0);
const target = (event: Pick<IAlumniEvent, '_id' | 'title'>) => ({ type: 'event', id: String(event._id), label: event.title });

/** Who may set this up: the office anything, a lead a free event for their own chapter. */
async function assertAllowed(organiser: Organiser, input: EventInput): Promise<void> {
  const { campus } = organiser.actor;
  if (organiser.chapters !== null) {
    if (!input.chapter || !organiser.chapters.includes(input.chapter)) throw ApiError.forbidden('You can only set up events for a chapter you lead.');
    if (input.audiences.some((audience) => audience !== `chapter:${input.chapter}`)) throw ApiError.forbidden('Your events are for your own chapter. The alumni office can open one to more people.');
    if (isPaid(input.ticketTypes)) throw ApiError.forbidden('Tickets that cost money are set up by the alumni office.');
  }
  const named = [...new Set([input.chapter, ...input.audiences.map((audience) => parseAudience(audience)!).filter(({ kind }) => kind === 'chapter').map(({ value }) => value)].filter((id): id is string => Boolean(id)))];
  if (named.length && (await Chapter.countDocuments({ _id: { $in: named }, campus, archivedAt: { $exists: false } })) !== named.length) throw ApiError.unprocessable('One of those chapters has closed.');
}

const details = (input: EventInput) => {
  const { ticketTypes: _types, chapter: _chapter, refundUntil: _refund, ...rest } = input;
  void _types; void _chapter; void _refund;
  return rest;
};

/** The tickets as asked for, keeping what each has already sold. */
function mergeTypes(input: EventInput['ticketTypes'], held: readonly TicketType[]): TicketType[] {
  const before = new Map(held.map((type) => [String(type._id), type]));
  const next = input.map(({ id, memberPrice, ...type }): TicketType => {
    const old = id ? before.get(id) : undefined;
    if (old && type.limit > 0 && type.limit < old.taken) throw ApiError.unprocessable('Some fields need fixing.', { ticketTypes: `${old.taken} of “${old.name}” have already gone.` });
    if (old && old.taken > 0 && old.who !== type.who) throw ApiError.unprocessable('Some fields need fixing.', { ticketTypes: `Some of “${old.name}” have already gone, so who it is for cannot change.` });
    return { ...type, ...(typeof memberPrice === 'number' ? { memberPrice } : {}), _id: old?._id ?? new Types.ObjectId(), taken: old?.taken ?? 0 };
  });
  const kept = new Set(next.map((type) => String(type._id)));
  const lost = held.find((type) => type.taken > 0 && !kept.has(String(type._id)));
  if (lost) throw ApiError.unprocessable('Some fields need fixing.', { ticketTypes: `Some of “${lost.name}” have already gone, so it has to stay.` });
  return next;
}

export async function createEvent(organiser: Organiser, input: EventInput): Promise<{ id: string }> {
  await assertAllowed(organiser, input);
  const event = await AlumniEvent.create({
    ...details(input), campus: organiser.actor.campus, createdBy: organiser.actor.id, ticketTypes: mergeTypes(input.ticketTypes, []),
    ...(input.chapter ? { chapter: input.chapter } : {}), ...(input.refundUntil ? { refundUntil: input.refundUntil } : {}),
  });
  return { id: String(event._id) };
}

async function run(organiser: Organiser, id: string): Promise<IAlumniEvent> {
  const event = await AlumniEvent.findOne({ _id: id, ...runBy(organiser) }).lean<IAlumniEvent>();
  if (!event) throw ApiError.notFound('That event is no longer here.');
  return event;
}

export async function updateEvent(organiser: Organiser, id: string, input: EventInput): Promise<void> {
  await assertAllowed(organiser, input);
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const event = await run(organiser, id);
    if (event.status === 'cancelled') throw ApiError.conflict('This event was cancelled.');
    // The office may have put a price on it since.
    if (organiser.chapters !== null && isPaid(event.ticketTypes)) throw ApiError.forbidden('The alumni office looks after events that cost money.');
    if (input.capacity < event.taken) throw ApiError.unprocessable('Some fields need fixing.', { capacity: `${event.taken} places have already gone.` });
    if (event.status === 'published' && isPaid(input.ticketTypes)) await assertCanSell(event.campus);
    const moved = event.status === 'published' && (+event.startsAt !== +input.startsAt || +event.endsAt !== +input.endsAt || event.venue !== input.venue || event.city !== input.city || event.link !== input.link);
    const saved = await AlumniEvent.updateOne(
      // Someone booking in the meantime changes both of these, and then it is worked out again.
      { _id: event._id, status: event.status, taken: event.taken, updatedAt: event.updatedAt },
      {
        $set: { ...details(input), ticketTypes: mergeTypes(input.ticketTypes, event.ticketTypes), ...(input.chapter ? { chapter: input.chapter } : {}), ...(input.refundUntil ? { refundUntil: input.refundUntil } : {}) },
        $unset: { ...(input.chapter ? {} : { chapter: 1 }), ...(input.refundUntil ? {} : { refundUntil: 1 }) },
        ...(moved ? { $inc: { revision: 1 } } : {}),
      },
      { runValidators: true }
    );
    if (saved.modifiedCount === 0) continue;
    if (moved) await enqueue({ type: EVENT_JOB, campus: event.campus, payload: { eventId: id, notice: 'moved' }, dedupeKey: `event:${id}:moved:${event.revision + 1}` });
    if (event.status === 'published') await promote(id);
    return;
  }
  throw ApiError.conflict('People are booking right now. Try again in a moment.');
}

export async function publishEvent(organiser: Organiser, id: string): Promise<void> {
  const event = await run(organiser, id);
  if (event.startsAt <= new Date()) throw ApiError.conflict('The start time has already gone. Change it first.');
  if (isPaid(event.ticketTypes)) {
    assertOffice(organiser, 'Tickets that cost money are published by the alumni office.');
    await assertCanSell(event.campus);
  }
  const done = await AlumniEvent.updateOne({ _id: event._id, status: 'draft', updatedAt: event.updatedAt }, { $set: { status: 'published', publishedAt: new Date() } });
  if (done.modifiedCount === 0) throw ApiError.conflict('This has changed since. Reload the page and look again.');
  await recordAudit({ actor: organiser.actor, action: 'event.published', target: target(event) });
}

/** Calls it off. Everyone is told and refunded in the background, a few at a time. */
export async function cancelEvent(organiser: Organiser, id: string): Promise<void> {
  const event = await run(organiser, id);
  if (isPaid(event.ticketTypes)) assertOffice(organiser, 'Only the alumni office can cancel an event people have paid for.');
  if (event.endsAt <= new Date()) throw ApiError.conflict('It is already over.');
  // Written first: if the next step is lost, asking again puts it right.
  const done = await AlumniEvent.updateOne({ _id: event._id, status: { $in: ['published', 'cancelled'] } }, { $set: { status: 'cancelled' } });
  if (done.matchedCount === 0) throw ApiError.conflict('It was never published. Delete it instead.');
  const queued = await enqueue({ type: EVENT_JOB, campus: event.campus, payload: { eventId: id, notice: 'cancelled', by: { id: organiser.actor.id, name: organiser.actor.name } }, dedupeKey: `event:${id}:cancelled` });
  if (queued) await recordAudit({ actor: organiser.actor, action: 'event.cancelled', target: target(event), detail: { places: event.taken } });
}

export async function deleteDraft(organiser: Organiser, id: string): Promise<void> {
  const event = await run(organiser, id);
  const gone = await AlumniEvent.deleteOne({ _id: event._id, status: 'draft' });
  if (gone.deletedCount === 0) throw ApiError.conflict('It has been published. Cancel it instead, so that people are told.');
}

/* ───────────────── Telling everyone ───────────────── */

export const EVENT_JOB = 'event.everyone';
interface EveryoneJob {
  eventId: string;
  notice: 'moved' | 'cancelled';
  by?: { id: string; name: string };
}

export const eventHandler: JobHandler<EveryoneJob> = {
  type: EVENT_JOB,
  async run({ eventId, notice, by }, { cursor, save, shouldStop }) {
    const event = await AlumniEvent.findById(eventId).lean<IAlumniEvent>();
    if (!event) return { done: true };
    const where = { event: event._id, ...(notice === 'moved' ? { status: 'confirmed' as const } : { live: true }) };
    let after = cursor as string | undefined;
    for (;;) {
      const booking = await EventBooking.findOne({ ...where, ...(after ? { _id: { $gt: after } } : {}) }).sort({ _id: 1 }).lean<IEventBooking>();
      if (!booking) return { done: true };
      if (shouldStop()) return { done: false };
      if (notice === 'moved') await tell('moved', event, booking);
      else await cancelForThem(event, booking, 'cancelled', by);
      after = String(booking._id);
      await save(after);
    }
  },
};

/* ───────────────── Looking ───────────────── */

const brief = (event: IAlumniEvent, chapters: Map<string, string>) => ({
  id: String(event._id), title: event.title, kind: event.kind, status: event.status, startsAt: event.startsAt, endsAt: event.endsAt, venue: event.venue, city: event.city,
  chapter: event.chapter ? (chapters.get(String(event.chapter)) ?? '') : '', capacity: event.capacity, taken: event.taken, paid: isPaid(event.ticketTypes),
});

export const chapterNames = async (campus: string, ids: readonly (AnyId | undefined)[]) =>
  new Map((await Chapter.find({ campus, _id: { $in: ids.filter((id) => id !== undefined) } }).select('name').lean()).map((chapter) => [String(chapter._id), chapter.name]));

export const runQuery = paginationSchema.extend({ when: z.enum(['ahead', 'past']).default('ahead'), chapter: objectId.optional() });
export async function listRun(organiser: Organiser, { when, chapter, page, limit }: z.infer<typeof runQuery>, now = new Date()) {
  const where = { $and: [runBy(organiser), chapter ? { chapter: new Types.ObjectId(chapter) } : {}], endsAt: when === 'ahead' ? { $gt: now } : { $lte: now } };
  const [events, total] = await Promise.all([
    AlumniEvent.find(where).sort({ startsAt: when === 'ahead' ? 1 : -1 }).skip(paginate({ page, limit }).skip).limit(limit).lean<IAlumniEvent[]>(), AlumniEvent.countDocuments(where),
  ]);
  const names = await chapterNames(organiser.actor.campus, events.map((event) => event.chapter));
  return { events: events.map((event) => brief(event, names)), pagination: pageMeta({ page, limit }, total) };
}
export type RunList = Awaited<ReturnType<typeof listRun>>;

export async function readRun(organiser: Organiser, id: string) {
  const event = await run(organiser, id);
  const [names, groups, money] = await Promise.all([
    chapterNames(event.campus, [event.chapter]),
    EventBooking.aggregate<{ _id: string; people: number; inside: number }>([
      { $match: { event: event._id } },
      { $group: { _id: '$status', people: { $sum: { $size: '$people' } }, inside: { $sum: { $size: { $filter: { input: '$people', cond: { $gt: ['$$this.inAt', null] } } } } } } },
    ]),
    organiser.chapters === null
      ? Payment.aggregate<{ taken: number; refunded: number }>([
          { $match: { campus: event.campus, purpose: 'event', status: 'paid', subject: { $in: await EventBooking.find({ event: event._id, payment: { $exists: true } }).distinct('_id') } } },
          { $group: { _id: null, taken: { $sum: '$amount' }, refunded: { $sum: '$refunded' } } },
        ])
      : [],
  ]);
  const count = new Map(groups.map((group) => [group._id, group]));
  return {
    ...brief(event, names), about: event.about, state: event.state, link: event.link, chapterId: event.chapter ? String(event.chapter) : null, audiences: event.audiences,
    maxGuests: event.maxGuests, closesAt: event.closesAt, refundUntil: event.refundUntil ?? null,
    ticketTypes: event.ticketTypes.map((type) => ({ id: String(type._id), name: type.name, who: type.who, price: type.price, memberPrice: type.memberPrice ?? null, gstRate: type.gstRate, limit: type.limit, taken: type.taken })),
    coming: count.get('confirmed')?.people ?? 0, paying: count.get('held')?.people ?? 0, waiting: count.get('waiting')?.people ?? 0, inside: count.get('confirmed')?.inside ?? 0,
    money: money[0] ? { taken: money[0].taken, refunded: money[0].refunded } : null,
    /** A lead can look at one that costs money, and run the door, but not change it. */
    canEdit: event.status !== 'cancelled' && (organiser.chapters === null || !isPaid(event.ticketTypes)),
  };
}
export type RunView = Awaited<ReturnType<typeof readRun>>;

export const guestsQuery = paginationSchema.extend({ q: z.string().trim().max(80).optional(), status: z.enum(BOOKING_STATUSES).default('confirmed') });
export async function listGuests(organiser: Organiser, id: string, { q, status, page, limit }: z.infer<typeof guestsQuery>) {
  const event = await run(organiser, id);
  const where = { event: event._id, status, ...(q ? { $or: [{ name: containing(q) }, { 'people.name': containing(q) }] } : {}) };
  const [bookings, total] = await Promise.all([
    EventBooking.find(where).sort(status === 'waiting' ? { createdAt: 1 } : { name: 1 }).skip(paginate({ page, limit }).skip).limit(limit).lean<IEventBooking[]>(), EventBooking.countDocuments(where),
  ]);
  return {
    bookings: bookings.map((booking) => ({
      id: String(booking._id), name: booking.name, status: booking.status, amount: booking.amount, bookedAt: booking.createdAt, heldUntil: booking.heldUntil ?? null,
      people: booking.people.map((person) => ({ name: person.name, guest: person.guest, type: person.typeName, inAt: person.inAt ?? null })),
    })),
    pagination: pageMeta({ page, limit }, total),
  };
}
export type GuestList = Awaited<ReturnType<typeof listGuests>>;

/** Name badges, catering, a paper list for the door. */
export async function guestRows(organiser: Organiser, id: string): Promise<unknown[][]> {
  const event = await run(organiser, id);
  const bookings = await EventBooking.find({ event: event._id, status: 'confirmed' }).sort({ name: 1 }).lean<IEventBooking[]>();
  return [
    ['Name', 'Ticket', 'Guest of', 'Paid (₹)', 'Came in'],
    ...bookings.flatMap((booking) => booking.people.map((person) => [person.name, person.typeName, person.guest ? booking.name : '', person.price / 100, person.inAt ? 'Yes' : ''])),
  ];
}

export async function removeBooking(organiser: Organiser, id: string, bookingId: string): Promise<void> {
  const event = await run(organiser, id);
  const booking = await EventBooking.findOne({ _id: bookingId, event: event._id, live: true }).lean<IEventBooking>();
  if (!booking) throw ApiError.notFound('That booking has already gone.');
  if (booking.amount > 0) assertOffice(organiser, 'Only the alumni office can cancel a ticket someone paid for.');
  await cancelForThem(event, booking, 'removed', { id: organiser.actor.id, name: organiser.actor.name });
  await recordAudit({ actor: organiser.actor, action: 'booking.removed', target: target(event), detail: { name: booking.name, amount: booking.amount } });
}
