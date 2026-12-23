import { AlumniEvent, EventBooking } from '../models/AlumniEvent';
import { within, type Span } from './span';

export async function eventFigures(campus: string, span: Span) {
  const [held, ahead] = await Promise.all([
    AlumniEvent.find({ campus, status: 'published', startsAt: within(span) }).select('_id').lean(),
    AlumniEvent.countDocuments({ campus, status: 'published', startsAt: { $gte: span.to } }),
  ]);
  const events = held.map((event) => event._id);
  const [[people], alumni] = await Promise.all([
    EventBooking.aggregate<{ booked: number; came: number }>([
      { $match: { event: { $in: events }, status: 'confirmed' } },
      { $unwind: '$people' },
      { $group: { _id: null, booked: { $sum: 1 }, came: { $sum: { $cond: [{ $gt: ['$people.inAt', null] }, 1, 0] } } } },
    ]),
    EventBooking.distinct('user', { event: { $in: events }, status: 'confirmed' }),
  ]);
  return { held: events.length, ahead, booked: people?.booked ?? 0, came: people?.came ?? 0, alumni: alumni.length };
}
