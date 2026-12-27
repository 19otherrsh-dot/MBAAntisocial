import type { ReminderRule } from '../jobs/reminders';
import { AlumniEvent, EventBooking, type IAlumniEvent, type IEventBooking } from '../models/AlumniEvent';
import { noticeFor } from './notices';
import { chunksOf } from '../batches';

const HOUR = 3_600_000;

export const eventTomorrow: ReminderRule = {
  name: 'event_tomorrow',
  async *collect(now) {
    const events = AlumniEvent.find({ status: 'published', startsAt: { $gt: new Date(now.getTime() + 2 * HOUR), $lte: new Date(now.getTime() + 26 * HOUR) } }).lean<IAlumniEvent>().cursor();
    for await (const event of events) {
      const booked = EventBooking.find({ event: event._id, status: 'confirmed', user: { $exists: true } }).lean<IEventBooking>().cursor();
      for await (const bookings of chunksOf(booked)) yield bookings.map((booking) => ({
        // One that moves is worth a second reminder.
        key: `event:${String(booking._id)}:${event.startsAt.getTime()}`, notification: noticeFor('tomorrow', event, booking, booking.user!),
      }));
    }
  },
};
