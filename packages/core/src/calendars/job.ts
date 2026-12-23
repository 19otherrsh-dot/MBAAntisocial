import type { JobHandler } from '../jobs/queue';
import { CalendarEntry } from '../models/CalendarConnection';
import InterviewSlot, { type IInterviewSlot } from '../models/InterviewSlot';
import User from '../models/User';
import type { SessionSide } from '../constants';
import { sessionEvent } from '../sessions/service';
import { accessTo, markBroken } from './connections';
import { PermissionGone, type Entry } from './provider';
import { CALENDAR_JOB } from './queue';

/**
 * Makes one person's calendar say what the session says. Returns the link to a
 * video call, if theirs made one.
 */
async function syncOne(slot: IInterviewSlot | null, slotId: string, userId: string, side: SessionSide, otherName: string): Promise<string> {
  const held = await CalendarEntry.findOne({ slot: slotId, user: userId }).lean();
  const wanted = slot?.status === 'booked' && String(side === 'mentor' ? slot.mentor : slot.bookedBy) === userId;
  // Finished ones are left as they are: a calendar is also a diary.
  if (!held && !wanted) return '';
  if (slot && !wanted && (slot.status === 'completed' || slot.status === 'no_show')) return '';
  const access = await accessTo(userId);
  if (!access) return '';
  const { provider, accessToken } = access;
  try {
    if (!wanted) {
      await provider.remove(accessToken, held!.eventId);
      await CalendarEntry.deleteOne({ _id: held!._id });
      return '';
    }
    const event = sessionEvent(slot, side, otherName);
    const entry: Entry = {
      key: `${slotId}:${userId}`, start: slot.startAt, end: slot.endAt, title: event.title, location: slot.meetingLink,
      description: `${event.description}\n\n${event.url}`,
      wantsMeeting: side === 'mentor' && !slot.meetingLink,
    };
    const saved = (held && (await provider.update(accessToken, held.eventId, entry))) ?? (await provider.create(accessToken, entry));
    await CalendarEntry.updateOne({ slot: slotId, user: userId }, { $set: { provider: provider.id, eventId: saved.eventId } }, { upsert: true });
    return entry.wantsMeeting ? saved.joinUrl : '';
  } catch (error) {
    if (!(error instanceof PermissionGone)) throw error;
    await markBroken(userId);
    return '';
  }
}

/** Both apps can run this, so it happens whichever one is awake. */
export const calendarHandler: JobHandler = {
  type: CALENDAR_JOB,
  async run(payload) {
    const { slotId } = payload as { slotId: string };
    const read = () => InterviewSlot.findById(slotId).lean<IInterviewSlot>();
    let slot = await read();
    const entries = await CalendarEntry.find({ slot: slotId }).select('user').lean();
    const people = [...new Set([slot?.mentor, slot?.bookedBy, ...entries.map((entry) => entry.user)].filter(Boolean).map(String))];
    const names = new Map((await User.find({ _id: { $in: people } }).select('name').lean()).map((person) => [String(person._id), person.name]));
    const hostId = slot ? String(slot.mentor) : '';

    // The host first: a call made in their calendar is the link everyone else needs.
    if (hostId) {
      const joinUrl = await syncOne(slot, slotId, hostId, 'mentor', names.get(String(slot!.bookedBy)) ?? 'your guest');
      if (joinUrl) {
        await InterviewSlot.updateOne({ _id: slotId, meetingLink: '' }, { $set: { meetingLink: joinUrl } });
        slot = await read();
      }
    }
    for (const person of people) if (person !== hostId) await syncOne(slot, slotId, person, 'mentee', names.get(hostId) ?? 'your host');
    return { done: true };
  },
};
