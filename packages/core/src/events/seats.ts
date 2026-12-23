import { AlumniEvent, type AnyId, type Attendee, type IAlumniEvent } from '../models/AlumniEvent';

/** Places at an event. The counts live on the event and move in single conditional updates, so nobody can be sold a place that is not there. */
type Party = readonly Pick<Attendee, 'type'>[];

function byType(people: Party): Array<[id: string, count: number]> {
  const counts = new Map<string, number>();
  for (const { type } of people) counts.set(String(type), (counts.get(String(type)) ?? 0) + 1);
  return [...counts];
}

const change = (counts: Array<[string, number]>, sign: 1 | -1, total: number) => ({
  update: { $inc: { taken: sign * total, ...Object.fromEntries(counts.map(([, count], i) => [`ticketTypes.$[t${i}].taken`, sign * count])) } },
  options: { arrayFilters: counts.map(([id], i) => ({ [`t${i}._id`]: id })) },
});

/** Takes places for everyone in the party, or for nobody. */
export async function takeSeats(eventId: AnyId, people: Party): Promise<boolean> {
  const counts = byType(people);
  // The limits are part of the condition. If one has just been changed the update misses, and is tried once more against the new one.
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const event = await AlumniEvent.findOne({ _id: eventId, status: 'published' }).lean<IAlumniEvent>();
    if (!event || event.taken + people.length > event.capacity) return false;
    const types = counts.map(([id, count]) => ({ type: event.ticketTypes.find((entry) => String(entry._id) === id), count }));
    if (types.some(({ type, count }) => !type || (type.limit > 0 && type.taken + count > type.limit))) return false;
    const { update, options } = change(counts, 1, people.length);
    const took = await AlumniEvent.updateOne(
      {
        _id: event._id, status: 'published', capacity: event.capacity, taken: { $lte: event.capacity - people.length },
        $and: types.map(({ type, count }) => ({ ticketTypes: { $elemMatch: { _id: type!._id, limit: type!.limit, ...(type!.limit ? { taken: { $lte: type!.limit - count } } : {}) } } })),
      },
      update, options
    );
    if (took.modifiedCount > 0) return true;
  }
  return false;
}

export async function releaseSeats(eventId: AnyId, people: Party): Promise<void> {
  const { update, options } = change(byType(people), -1, people.length);
  await AlumniEvent.updateOne({ _id: eventId, taken: { $gte: people.length } }, update, options);
}
