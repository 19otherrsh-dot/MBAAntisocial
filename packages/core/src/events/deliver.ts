import { AlumniEvent, EventBooking, type IAlumniEvent, type IEventBooking } from '../models/AlumniEvent';
import type { IPayment } from '../models/Payment';
import { tell } from './notices';
import { releaseSeats, takeSeats } from './seats';
import { giveUp } from './waitlist';

/**
 * The money for some tickets has arrived. The tickets themselves were written
 * down when the places were taken, so all this can ever do is confirm them:
 * hearing about a payment ten times cannot make a second one.
 */
export async function deliverTickets(payment: IPayment): Promise<boolean> {
  const booking = await EventBooking.findOne({ _id: payment.subject, payment: payment._id }).lean<IEventBooking>();
  if (!booking) return false;
  if (booking.status === 'confirmed') return true;
  const event = await AlumniEvent.findById(booking.event).lean<IAlumniEvent>();
  if (!event) return false;

  const stillOn = event.status === 'published' && event.endsAt > new Date();
  const confirm = async (from: 'held' | 'expired') =>
    EventBooking.findOneAndUpdate({ _id: booking._id, status: from }, { $set: { status: 'confirmed', live: true }, $unset: { heldUntil: 1 } }, { returnDocument: 'after' })
      .lean<IEventBooking>()
      // They gave up on this one and have booked again since.
      .catch((error: { code?: number }) => { if (error.code === 11000) return null; throw error; });

  if (stillOn) {
    let confirmed = await confirm('held');
    // Too slow, and the places went back. They may still be there.
    if (!confirmed && (await takeSeats(event._id, booking.people))) {
      confirmed = await confirm('expired');
      if (!confirmed) await releaseSeats(event._id, booking.people);
    }
    if (confirmed) {
      await tell('confirmed', event, confirmed);
      return true;
    }
    // Two reports of one payment at the same moment: the other one did it.
    if (await EventBooking.exists({ _id: booking._id, status: 'confirmed' })) return true;
  }
  await tell('tooLate', event, booking);
  return false;
}

/** The office is sending the money back, and the tickets with it. */
export async function takeBackTickets(payment: IPayment): Promise<void> {
  const booking = await EventBooking.findOne({ _id: payment.subject, payment: payment._id, status: 'confirmed' }).lean<IEventBooking>();
  if (!booking || !(await giveUp(booking, 'cancelled'))) return;
  const event = await AlumniEvent.findById(booking.event).lean<IAlumniEvent>();
  if (event) await tell('removed', event, booking);
}
