import { Types } from 'mongoose';
import { z } from 'zod';
import { ApiError } from '../api/errors';
import { isCurrentMember } from '../dues/standing';
import { AlumniEvent, EventBooking, type Attendee, type IAlumniEvent, type IEventBooking, type TicketFor } from '../models/AlumniEvent';
import { Payment, type IPayment, type PaymentLine } from '../models/Payment';
import { askRefund } from '../payments/refunds';
import { dropPayment } from '../payments/settle';
import { startPayment } from '../payments/start';
import { objectId } from '../routes/schemas';
import { tell } from './notices';
import { openTo, type Visitor } from './people';
import { admit, giveUp } from './waitlist';

/** Booking, paying for, and giving back tickets. */
export const bookSchema = z.object({
  ticket: objectId,
  guests: z.array(z.object({ name: z.string().trim().min(2, 'Enter their name.').max(80), ticket: objectId })).max(10).default([]),
  /** Join the queue if there is no room. */
  wait: z.boolean().default(false),
});
export type BookingRequest = z.infer<typeof bookSchema>;

const bySameId = (id: unknown) => (entry: { _id: unknown }) => String(entry._id) === String(id);

/** Everyone in the party, at the price each pays. Prices come from the event, never from the request. */
function partyFor(event: IAlumniEvent, visitor: Visitor, request: BookingRequest, member: boolean): Attendee[] {
  if (request.guests.length > event.maxGuests) throw ApiError.unprocessable(event.maxGuests ? `You can bring up to ${event.maxGuests}.` : 'This one is for alumni only, without guests.');
  const seat = (who: TicketFor, ticket: string, name: string): Attendee => {
    const type = event.ticketTypes.find((entry) => bySameId(ticket)(entry) && entry.who === who);
    if (!type) throw ApiError.unprocessable('That ticket is no longer on sale. Reload the page.');
    const price = who === 'alum' && member ? (type.memberPrice ?? type.price) : type.price;
    return { _id: new Types.ObjectId(), name, guest: who === 'guest', type: type._id, typeName: type.name, price, gstRate: type.gstRate };
  };
  return [seat('alum', request.ticket, visitor.actor.name), ...request.guests.map((guest) => seat('guest', guest.ticket, guest.name))];
}

/** Groups the party into bill lines: "Guest × 2". */
export function linesFor(event: Pick<IAlumniEvent, 'title'>, people: readonly Attendee[]): PaymentLine[] {
  const lines = new Map<string, PaymentLine>();
  for (const { typeName, price, gstRate } of people) {
    const key = `${typeName}|${price}|${gstRate}`;
    const line = lines.get(key);
    if (line) line.quantity += 1;
    else lines.set(key, { label: `${event.title}: ${typeName}`.slice(0, 160), quantity: 1, price, gstRate });
  }
  return [...lines.values()];
}

export async function book(visitor: Visitor, eventId: string, request: BookingRequest): Promise<{ status: IEventBooking['status']; payment?: string }> {
  const { id: user, campus, name } = visitor.actor;
  const event = await AlumniEvent.findOne({ _id: eventId, status: 'published', ...openTo(visitor) }).lean<IAlumniEvent>();
  if (!event) throw ApiError.notFound('That event is no longer here.');
  if (event.closesAt <= new Date()) throw ApiError.conflict('Booking has closed.');
  const people = partyFor(event, visitor, request, await isCurrentMember(campus, user));
  const amount = people.reduce((sum, person) => sum + person.price, 0);

  // Everyone starts in the queue, and is let through at once when there is room.
  const booking = await EventBooking.create({ campus, event: event._id, user, name, people, amount, status: 'waiting', live: true }).catch((error: { code?: number }) => {
    if (error.code === 11000) throw ApiError.conflict('You already have a booking for this. Cancel it first to change who is coming.');
    throw error;
  });
  let mine = await admit(event, booking.toObject(), false);
  if (!mine && (await expireHolds(new Date(), { event: event._id })) > 0) {
    // Someone never finished paying. Their places went to whoever was first in the queue, which may be this person.
    mine = await EventBooking.findOne({ _id: booking._id, status: { $in: ['held', 'confirmed'] } }).lean<IEventBooking>();
  }
  if (mine) return mine.status === 'held' ? { status: 'held', payment: await payFor(visitor, String(booking._id)) } : { status: mine.status };
  if (request.wait) return { status: 'waiting' };
  await EventBooking.deleteOne({ _id: booking._id, status: 'waiting' });
  throw new ApiError(409, 'full', people.length > 1 ? 'There is not enough room left for all of you.' : 'It is full.');
}

const own = async (visitor: Visitor, id: string) => {
  const booking = await EventBooking.findOne({ _id: id, user: visitor.actor.id, campus: visitor.actor.campus }).lean<IEventBooking>();
  if (!booking) throw ApiError.notFound('There is no such booking.');
  return booking;
};

/** The payment for a held booking, opened the first time it is asked for. */
export async function payFor(visitor: Visitor, id: string): Promise<string> {
  const booking = await own(visitor, id);
  if (booking.status !== 'held' || booking.heldUntil! <= new Date()) throw ApiError.conflict('These places are no longer being held. Book again.');
  if (booking.payment) return String(booking.payment);
  const event = (await AlumniEvent.findById(booking.event).lean<IAlumniEvent>())!;
  const payment = await startPayment({
    campus: booking.campus, purpose: 'event', subject: booking._id, payer: visitor.actor, description: event.title, lines: linesFor(event, booking.people), place: event.state,
  });
  const taken = await EventBooking.updateOne({ _id: booking._id, status: 'held', payment: { $exists: false } }, { $set: { payment: payment._id } });
  if (taken.modifiedCount > 0) return String(payment._id);
  // Asked for twice at once. Nobody has seen this one, so nobody can pay it.
  await Payment.updateOne({ _id: payment._id }, { $set: { status: 'dropped' } });
  return payFor(visitor, id);
}

/** Whether cancelling now would bring the money back. */
export const refundsNow = (event: Pick<IAlumniEvent, 'refundUntil'>, now = new Date()) => Boolean(event.refundUntil && event.refundUntil > now);

async function refundBooking(booking: IEventBooking, reason: string, by?: { id: string; name: string }): Promise<boolean> {
  const payment = booking.payment && (await Payment.findOne({ _id: booking.payment, status: 'paid' }).lean<IPayment>());
  // The office may already have sent some of it back.
  if (!payment || payment.refundable === 0) return false;
  return askRefund({ payment, amount: payment.refundable, reason, key: `booking:${booking._id}`, by });
}

export async function cancelBooking(visitor: Visitor, id: string): Promise<{ refunded: boolean }> {
  const booking = await own(visitor, id);
  if (booking.status === 'held' && booking.payment && !(await dropPayment(booking.payment))) {
    throw ApiError.conflict('Your payment has just come through, so you have your tickets. Cancel them from the event page if you want to.');
  }
  if (!booking.live) throw ApiError.conflict('This has already been cancelled.');
  const event = await AlumniEvent.findById(booking.event).lean<IAlumniEvent>();
  if (booking.status === 'confirmed' && event && event.startsAt <= new Date()) throw ApiError.conflict('It has already started.');
  if (!(await giveUp(booking, 'cancelled'))) throw ApiError.conflict('Something changed just now. Reload the page and look again.');
  return { refunded: booking.status === 'confirmed' && Boolean(event && refundsNow(event)) && (await refundBooking(booking, 'Cancelled by the buyer')) };
}

/** The event is off, or the organisers are taking a ticket back: always with all the money. */
export async function cancelForThem(event: IAlumniEvent, booking: IEventBooking, notice: 'cancelled' | 'removed', by?: { id: string; name: string }): Promise<void> {
  let current = booking;
  if (current.status === 'held' && current.payment && !(await dropPayment(current.payment))) current = (await EventBooking.findById(booking._id).lean<IEventBooking>())!;
  // Paid just as it was called off: settling has already sent the money back.
  if (!current.live || !(await giveUp(current, 'cancelled'))) return;
  await refundBooking(current, notice === 'cancelled' ? 'Event cancelled' : 'Cancelled by the organisers', by);
  await tell(notice, event, current);
}

/** How long to go on asking about a payment. A college that has changed its Razorpay account can never be told. */
const ASK_FOR = 24 * 3_600_000;

/**
 * Lets go of places nobody paid for. Asks about the payment first, and when that
 * cannot be answered leaves them for next time, up to a day. Money that turns up
 * after that is dealt with like any other that is late.
 */
export async function expireHolds(now = new Date(), only: Record<string, unknown> = {}): Promise<number> {
  const lapsed = await EventBooking.find({ ...only, status: 'held', heldUntil: { $lte: now } }).sort({ heldUntil: 1 }).limit(200).lean<IEventBooking[]>();
  let count = 0;
  for (const booking of lapsed) {
    try {
      const unpaid = !booking.payment || (await dropPayment(booking.payment).catch((error) => {
        if (now.getTime() - booking.heldUntil!.getTime() > ASK_FOR) return true;
        throw error;
      }));
      if (!unpaid) continue;
      if (!(await giveUp(booking, 'expired'))) continue;
      count += 1;
      const event = booking.offered && (await AlumniEvent.findById(booking.event).lean<IAlumniEvent>());
      if (event) await tell('lapsed', event, booking);
    } catch (error) {
      console.error(JSON.stringify({ level: 'error', msg: 'hold not released', booking: String(booking._id), error: String(error) }));
    }
  }
  return count;
}
