import type { PersonalData } from '../account/personal-data';
import { AlumniEvent, EventBooking, EventPhoto, type IEventBooking, type IEventPhoto } from '../models/AlumniEvent';
import { cancelBooking } from './booking';
import { deletePhoto } from './photos';

const GONE = 'Someone who has left';

export const EVENT_DATA: PersonalData = {
  async collect({ id }) {
    const bookings = await EventBooking.find({ user: id }).lean<IEventBooking[]>();
    const events = await AlumniEvent.find({ _id: { $in: bookings.map((booking) => booking.event) } }).select('title startsAt').lean();
    const event = new Map(events.map((each) => [String(each._id), each]));
    return {
      eventBookings: bookings.map(({ campus, event: which, people, amount, status, createdAt }) => ({
        campus, event: event.get(String(which))?.title, startsAt: event.get(String(which))?.startsAt, amount, status, createdAt, people: people.map(({ name, typeName, inAt }) => ({ name, ticket: typeName, cameIn: inAt })),
      })),
    };
  },
  async erase({ id }) {
    // Cancelled as they would have done it themselves: the place goes to the next person, and the money back if it is not too late.
    for (const { _id, campus } of await EventBooking.find({ user: id, live: true }).select('campus').lean()) {
      const actor = { id: String(id), campus, name: '', email: '' };
      await cancelBooking({ actor, profile: null }, String(_id)).catch((error) => console.error('[erase] booking not cancelled:', String(error)));
    }
    for (const photo of await EventPhoto.find({ user: id }).lean<IEventPhoto[]>()) await deletePhoto(photo).catch((error) => console.error('[erase] photo not deleted:', String(error)));
    // Its file goes when the uploads do; nothing should point at one that has.
    await EventPhoto.deleteMany({ user: id });
    // The event still needs to know how many came, not who.
    await EventBooking.updateMany({ user: id }, { $set: { name: GONE, 'people.$[].name': GONE }, $unset: { user: 1, live: 1 } });
  },
};
