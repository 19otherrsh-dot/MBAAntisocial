import { createHash } from 'node:crypto';
import { z } from 'zod';
import { ApiError } from '../api/errors';
import { AlumniEvent, EventBooking, type IAlumniEvent, type IEventBooking } from '../models/AlumniEvent';
import { objectId } from '../routes/schemas';
import { makeCode } from '../security/codes';
import { runBy, type Organiser } from './people';

/**
 * The door. A phone takes the guest list with it and works from that, so it
 * does not matter whether the venue has a signal: it notes who came in and
 * tells us when it can. Two doors can both be offline, so what they say is
 * merged person by person, and the latest word wins.
 */
const TICKET = 'ticket';
export const ticketCode = (attendeeId: unknown) => makeCode(TICKET, String(attendeeId));
/** The list carries these rather than the codes, so a lost phone is not a stack of blank tickets. */
export const codeHash = (code: string) => createHash('sha256').update(code).digest('hex').slice(0, 32);

async function eventAt(organiser: Organiser, id: string): Promise<IAlumniEvent> {
  const event = await AlumniEvent.findOne({ _id: id, status: 'published', ...runBy(organiser) }).lean<IAlumniEvent>();
  if (!event) throw ApiError.notFound('That event is no longer here.');
  return event;
}

const HOURS = 3_600_000;
/** The list is names of people. It is there for the day, and not much longer. */
const OPENS_BEFORE = 48 * HOURS;
const CLOSES_AFTER = 24 * HOURS;

export async function doorList(organiser: Organiser, id: string, now = new Date()) {
  const event = await eventAt(organiser, id);
  if (now.getTime() < event.startsAt.getTime() - OPENS_BEFORE) throw new ApiError(409, 'too_early', 'The door list opens two days before the event.');
  if (now.getTime() > event.endsAt.getTime() + CLOSES_AFTER) throw new ApiError(409, 'over', 'This event is over, so its door list has closed.');
  const bookings = await EventBooking.find({ event: event._id, status: 'confirmed' }).select('name people').lean<Pick<IEventBooking, '_id' | 'name' | 'people'>[]>();
  return {
    event: { id, title: event.title, startsAt: event.startsAt, venue: event.venue, forgetAt: new Date(event.endsAt.getTime() + CLOSES_AFTER) },
    people: bookings
      .flatMap((booking) => booking.people.map((person) => ({
        id: String(person._id), hash: codeHash(ticketCode(person._id)), name: person.name, with: person.guest ? booking.name : '', type: person.typeName,
        inAt: person.inAt ?? null, doorAt: person.doorAt ?? null,
      })))
      .sort((a, b) => a.name.localeCompare(b.name)),
    at: now,
  };
}
export type DoorList = Awaited<ReturnType<typeof doorList>>;

export const doorSchema = z.object({
  entries: z.array(z.object({ id: objectId, in: z.boolean(), at: z.coerce.date() })).max(2000),
});

/** What the door has noted since it last had a signal. Sending the same notes twice changes nothing. */
export async function recordDoor(organiser: Organiser, id: string, { entries }: z.infer<typeof doorSchema>, now = new Date()): Promise<DoorList> {
  const event = await eventAt(organiser, id);
  const earliest = event.startsAt.getTime() - OPENS_BEFORE;
  if (entries.length > 0) {
    await EventBooking.bulkWrite(
      entries.map(({ id: person, in: isIn, at: said }) => {
        // A phone's clock can be anything. Within reason, it is believed.
        const at = new Date(Math.min(Math.max(said.getTime(), earliest), now.getTime()));
        return {
          updateOne: {
            filter: { event: event._id, status: 'confirmed', people: { $elemMatch: { _id: person, $or: [{ doorAt: { $exists: false } }, { doorAt: { $lt: at } }] } } },
            update: isIn ? { $set: { 'people.$.inAt': at, 'people.$.doorAt': at } } : { $set: { 'people.$.doorAt': at }, $unset: { 'people.$.inAt': 1 } },
          },
        };
      }) as never,
      { ordered: true }
    );
  }
  return doorList(organiser, id, now);
}
