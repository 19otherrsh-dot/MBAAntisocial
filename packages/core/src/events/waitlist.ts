import { AlumniEvent, EventBooking, type AnyId, type IAlumniEvent, type IEventBooking } from '../models/AlumniEvent';
import { tell } from './notices';
import { releaseSeats, takeSeats } from './seats';

const MINUTE = 60_000;
/** Long enough to find a card, short enough not to keep a place from someone else for nothing. */
export const HOLD_MINUTES = 20;
/** Someone offered a place from the list may be asleep. */
const OFFER_HOURS = 24;

/**
 * Gives someone in the queue their places, if there are enough. Everyone comes
 * in this way, including people who never have to wait. Free ones are confirmed
 * on the spot; the rest are held while they pay. Null when there is no room.
 */
export async function admit(event: IAlumniEvent, booking: IEventBooking, offered: boolean, now = new Date()): Promise<IEventBooking | null> {
  if (!(await takeSeats(event._id, booking.people))) return null;
  const lapses = Math.min(now.getTime() + (offered ? OFFER_HOURS * 60 : HOLD_MINUTES) * MINUTE, event.startsAt.getTime());
  const next = await EventBooking.findOneAndUpdate(
    { _id: booking._id, status: 'waiting' },
    { $set: booking.amount === 0 ? { status: 'confirmed', offered } : { status: 'held', offered, heldUntil: new Date(lapses) } },
    { returnDocument: 'after' }
  ).lean<IEventBooking>();
  if (!next) {
    // They left the queue in the same moment.
    await releaseSeats(event._id, booking.people);
    return null;
  }
  if (next.status === 'confirmed') await tell('confirmed', event, next);
  else if (offered) await tell('offered', event, next);
  return next;
}

/** Places have come free: whoever has waited longest and fits gets them. A party too big for what is left does not hold up the people behind it. */
export async function promote(eventId: AnyId, now = new Date()): Promise<void> {
  const event = await AlumniEvent.findOne({ _id: eventId, status: 'published', startsAt: { $gt: now } }).lean<IAlumniEvent>();
  if (!event) return;
  for await (const booking of EventBooking.find({ event: event._id, status: 'waiting' }).sort({ createdAt: 1, _id: 1 }).lean<IEventBooking>().cursor()) {
    const fresh = await AlumniEvent.findById(event._id).select('taken capacity').lean();
    if (!fresh || fresh.taken >= fresh.capacity) return;
    await admit(event, booking, true, now);
  }
}

/** Ends a booking that has places, and passes them on. False when something else ended it first. */
export async function giveUp(booking: IEventBooking, to: 'cancelled' | 'expired'): Promise<boolean> {
  const ended = await EventBooking.updateOne(
    { _id: booking._id, status: booking.status },
    { $set: { status: to, ...(to === 'cancelled' ? { cancelledAt: new Date() } : {}) }, $unset: { live: 1, heldUntil: 1 } }
  );
  if (ended.modifiedCount === 0) return false;
  if (booking.status === 'held' || booking.status === 'confirmed') {
    await releaseSeats(booking.event, booking.people);
    await promote(booking.event);
  }
  return true;
}
