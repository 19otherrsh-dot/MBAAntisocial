import { ApiError } from '../api/errors';
import { appUrl } from '../app-url';
import type { CalendarEvent } from '../calendar';
import { queueCalendarSync } from '../calendars/queue';
import { CANCELLATION_NOTICE_HOURS, rubricFor, SESSION_TYPE_META, type SessionSide } from '../constants';
import { CalendarConnection } from '../models/CalendarConnection';
import InterviewSlot, { type IInterviewSlot } from '../models/InterviewSlot';
import MentorOffer from '../models/MentorOffer';
import User from '../models/User';
import { notify } from '../notifications';
import { areApart } from '../safety/blocks';
import { formatDateTime } from '../utils';
import { giveBackRequest } from './allowance';
import { rulesOf } from './origins';
import { assertBookingCapacity, assertMentorCapacity, assertNoMentorConflict, isInsideNoticeWindow } from './rules';
import { feedbackOpen, MENTEE_FIELDS, MENTOR_FIELDS, serialiseSlot, type PopulatedSlot } from './serialise';
import { holdsFor } from './times';

/**
 * Booking, moving, cancelling, closing and rating a session, for both apps.
 *
 * What an app does on top (the student app's points and badges) is handed in
 * as `events`, so nothing here knows there is a game.
 */
export interface SessionEvents {
  /** It took place. Called once per session. */
  held(session: { id: string; mentorId: string; menteeId: string | null }): Promise<void>;
  /** Someone said how it went. */
  reviewed(session: { id: string; authorId: string; side: SessionSide }): Promise<void>;
}
const QUIET: SessionEvents = { held: async () => {}, reviewed: async () => {} };

type Slot = Pick<IInterviewSlot, '_id' | 'startAt' | 'endAt' | 'sessionType' | 'origin' | 'meetingLink' | 'rescheduleHistory'>;
const labelOf = (slot: Pick<IInterviewSlot, 'sessionType'>) => SESSION_TYPE_META[slot.sessionType].label.toLowerCase();
const gone = () => ApiError.notFound('That slot no longer exists.');

/** Where one side deals with a session, as `notify` wants it. */
export const placeFor = (slot: Pick<IInterviewSlot, 'origin'>, side: SessionSide) => rulesOf(slot.origin).places[side];

/**
 * The calendar entry for a session. The uid is the slot id, so a reschedule or
 * cancellation updates the same entry in both people's calendars instead of
 * leaving a stale one behind.
 */
export function sessionEvent(slot: Slot, side: SessionSide, withName: string, cancelled = false): CalendarEvent {
  const { label } = SESSION_TYPE_META[slot.sessionType];
  const place = placeFor(slot, side);
  return {
    uid: `slot-${String(slot._id)}@mbaantisocial`,
    title: `${label} with ${withName}`,
    description: `${label}.${slot.meetingLink ? `\nJoin: ${slot.meetingLink}` : '\nThe host will add a meeting link.'}`,
    location: slot.meetingLink || undefined,
    url: appUrl(place.app, place.href),
    startTime: slot.startAt,
    endTime: slot.endAt,
    sequence: slot.rescheduleHistory.length + (cancelled ? 1 : 0),
    cancelled,
  };
}

/** The time as one side should read it. An alum may be anywhere, so theirs is on the clock their office hours are kept by. */
async function whenFor(side: SessionSide, slot: Pick<IInterviewSlot, 'origin' | 'campus'>, hostId: unknown, at: Date): Promise<string> {
  if (side === 'mentee' || slot.origin !== 'office_hours') return formatDateTime(at);
  const offer = await MentorOffer.findOne({ user: hostId as string, campus: slot.campus }).select('timeZone').lean();
  return formatDateTime(at, offer?.timeZone);
}

/** Tells both sides a booking is made. Shared by every way of making one. */
export async function announceBooking(slot: PopulatedSlot): Promise<void> {
  const host = slot.mentor as { _id: unknown; name: string };
  const guest = slot.bookedBy as { _id: unknown; name: string };
  const about = { kind: 'slot_booked' as const, entityType: 'slot', entity: String(slot._id) };
  const event = slot as unknown as Slot;
  const when = await whenFor('mentor', slot, host._id, slot.startAt);
  // A connected calendar makes the link by itself.
  const linked = Boolean(slot.meetingLink) || Boolean(await CalendarConnection.exists({ user: host._id as string, brokenAt: { $exists: false } }));
  await notify({
    ...about, ...placeFor(slot, 'mentor'),
    user: String(host._id),
    actor: String(guest._id),
    title: `${guest.name} booked your ${labelOf(slot)}`,
    body: linked ? `${when}${slot.bookingNote ? ` — "${slot.bookingNote.slice(0, 120)}"` : ''}` : `${when} — add a meeting link so they can join.`,
    calendar: sessionEvent(event, 'mentor', guest.name),
  });
  await notify({
    ...about, ...placeFor(slot, 'mentee'),
    user: String(guest._id),
    title: `You're booked: ${labelOf(slot)} with ${host.name}`,
    body: formatDateTime(slot.startAt),
    calendar: sessionEvent(event, 'mentee', host.name),
  });
  await queueCalendarSync(String(slot._id));
}

export const populated = (id: string) =>
  InterviewSlot.findById(id).populate('mentor', MENTOR_FIELDS).populate('bookedBy', MENTEE_FIELDS).lean();

/** The slot, and which side of it this person is on. */
async function asParticipant(userId: string, slotId: string, refusal: string) {
  const slot = await InterviewSlot.findById(slotId);
  if (!slot) throw gone();
  if (slot.mentor.toString() === userId) return { slot, side: 'mentor' as const, other: slot.bookedBy ?? null };
  if (slot.bookedBy?.toString() === userId) return { slot, side: 'mentee' as const, other: slot.mentor };
  throw ApiError.forbidden(refusal);
}

async function asHost(userId: string, slotId: string, refusal: string) {
  const found = await asParticipant(userId, slotId, refusal);
  if (found.side !== 'mentor') throw ApiError.forbidden(refusal);
  return found;
}

export function sessionService(events: SessionEvents = QUIET) {
  /** Closes a session that took place, exactly once however many requests ask. */
  async function markHeld(slotId: string): Promise<boolean> {
    const slot = await InterviewSlot.findOneAndUpdate({ _id: slotId, status: 'booked' }, { $set: { status: 'completed', completedAt: new Date() } })
      .select('mentor bookedBy').lean();
    if (!slot) return false;
    const menteeId = slot.bookedBy ? String(slot.bookedBy) : null;
    await User.updateOne({ _id: slot.mentor }, { $inc: { sessionsHosted: 1 } });
    if (menteeId) await User.updateOne({ _id: menteeId }, { $inc: { sessionsAttended: 1 } });
    await events.held({ id: slotId, mentorId: String(slot.mentor), menteeId });
    return true;
  }

  return {
    /** Takes a published slot. */
    async book(guest: { id: string; campus: string }, slotId: string, bookingNote: string) {
      const slot = await InterviewSlot.findById(slotId).select('mentor campus startAt').lean();
      // Another campus reads as "not found", so ids there cannot be probed for. So does someone there is a block between.
      if (!slot || slot.campus !== guest.campus || (await areApart(guest.id, String(slot.mentor)))) throw gone();
      if (String(slot.mentor) === guest.id) throw ApiError.badRequest('You cannot book your own slot.');
      if (slot.startAt.getTime() <= Date.now()) throw ApiError.conflict('That slot has already started.');
      await assertBookingCapacity(guest.id);
      await assertMentorCapacity(String(slot.mentor), slot.startAt);

      /*
       * Conditional update rather than read-then-write. Two juniors tapping
       * "book" at the same moment both pass the checks above; only the one
       * whose update matches `status: 'available'` wins, and the other gets a
       * clean 409. No points here either: both are credited once it happens.
       */
      const taken = await InterviewSlot.updateOne(
        { _id: slotId, status: 'available' },
        { $set: { status: 'booked', bookedBy: guest.id, bookedAt: new Date(), bookingNote } }
      );
      if (taken.modifiedCount === 0) throw ApiError.conflict('Someone just took that slot.');
      const booked = (await populated(slotId))!;
      await announceBooking(booked);
      return { slot: serialiseSlot(booked, guest.id), needsMeetingLink: !booked.meetingLink };
    },

    async cancel(userId: string, slotId: string, reason: string) {
      const { slot, side, other } = await asParticipant(userId, slotId, 'That is not your session.');
      if (slot.status !== 'booked') throw ApiError.conflict('Only a booked session can be cancelled.');
      if (feedbackOpen(slot)) throw ApiError.conflict('That session is over. Say how it went instead.');

      const late = isInsideNoticeWindow(slot.startAt);
      const names = await User.find({ _id: { $in: [slot.mentor, slot.bookedBy].filter((id) => id !== undefined) } }).select('name').lean();
      const nameOf = (id: unknown) => names.find((person) => String(person._id) === String(id))?.name ?? 'your session partner';
      // A host who cancels cannot make that time, so it is never offered again.
      const status = side === 'mentor' ? 'cancelled' : rulesOf(slot.origin).afterGuestCancels;
      const result = await InterviewSlot.updateOne(
        { _id: slotId, status: 'booked' },
        {
          $set: {
            status, cancelledAt: new Date(), cancelledBy: userId, cancellationReason: reason, wasLateCancellation: late,
            ...(status === 'available' ? { bookingNote: '' } : {}),
          },
          $unset: { holds: 1, ...(status === 'available' ? { bookedBy: 1, bookedAt: 1 } : {}) },
        }
      );
      if (result.modifiedCount === 0) throw ApiError.conflict('That session just changed. Look again.');
      if (side === 'mentee' && slot.countedIn) await giveBackRequest(String(slot.mentor), slot.campus, slot.countedIn);
      // Kept on the profile so a pattern of last-minute drops can be seen; nothing is penalised.
      if (late) await User.updateOne({ _id: userId }, { $inc: { lateCancellations: 1 } });

      if (other) {
        const theirs = side === 'mentor' ? 'mentee' : 'mentor';
        await notify({
          user: other, actor: userId, kind: 'slot_cancelled', ...placeFor(slot, theirs), entityType: 'slot', entity: slotId,
          title: `${nameOf(userId)} cancelled your ${labelOf(slot)}${late ? ' at short notice' : ''}`,
          body: `${await whenFor(theirs, slot, slot.mentor, slot.startAt)}${reason ? ` — "${reason.slice(0, 120)}"` : ''}`,
          calendar: sessionEvent(slot, theirs, nameOf(userId), true),
        });
      }
      await queueCalendarSync(slotId);
      return { slot: { _id: slotId, status }, wasLateCancellation: late, noticeHours: CANCELLATION_NOTICE_HOURS };
    },

    async reschedule(userId: string, slotId: string, startAt: Date, endAt: Date) {
      // Only the host owns the time; a guest who cannot make it cancels instead.
      const { slot } = await asHost(userId, slotId, 'Only the host can move a session.');
      if (slot.status !== 'available' && slot.status !== 'booked') throw ApiError.conflict('That session can no longer be moved.');
      if (feedbackOpen(slot)) throw ApiError.conflict('That session is over.');
      await assertNoMentorConflict(userId, startAt, endAt, slotId);

      const previousStart = slot.startAt;
      slot.rescheduleHistory.push({ from: previousStart, to: startAt, by: slot.mentor, at: new Date() });
      slot.startAt = startAt;
      slot.endAt = endAt;
      if (slot.holds) slot.holds = holdsFor(startAt, endAt);
      await slot.save().catch((error: { code?: number }) => {
        throw error.code === 11000 ? ApiError.conflict('Someone has just booked that time.') : error;
      });

      if (slot.bookedBy) {
        const host = await User.findById(userId).select('name').lean();
        await notify({
          user: slot.bookedBy, actor: userId, kind: 'slot_rescheduled', ...placeFor(slot, 'mentee'), entityType: 'slot', entity: slotId,
          title: `${host?.name ?? 'Your host'} moved your ${labelOf(slot)}`,
          body: `Now ${formatDateTime(startAt)} — it was ${formatDateTime(previousStart)}.`,
          calendar: sessionEvent(slot, 'mentee', host?.name ?? 'your host'),
        });
        await queueCalendarSync(slotId);
      }
      return { slot: { _id: slotId, startAt, endAt } };
    },

    /** Sets where to meet, any time before it is over. */
    async setLink(userId: string, slotId: string, meetingLink: string) {
      const { slot } = await asHost(userId, slotId, 'Only the host can set the meeting link.');
      if (slot.status !== 'available' && slot.status !== 'booked') throw ApiError.conflict('That session is over.');
      const changed = slot.meetingLink !== meetingLink;
      await InterviewSlot.updateOne({ _id: slotId }, { $set: { meetingLink } });
      if (changed && meetingLink && slot.bookedBy) {
        await notify({
          user: slot.bookedBy, actor: userId, kind: 'slot_rescheduled', ...placeFor(slot, 'mentee'), entityType: 'slot', entity: slotId,
          title: `The link for your ${labelOf(slot)} is ready`,
          body: `${formatDateTime(slot.startAt)}. Join: ${meetingLink}`,
        });
        await queueCalendarSync(slotId);
      }
      return { slot: { _id: slotId, meetingLink } };
    },

    async complete(userId: string, slotId: string, noShow: boolean) {
      const { slot } = await asHost(userId, slotId, 'Only the host can close out a session.');
      if (slot.status !== 'booked') throw ApiError.conflict('That session is not in a state that can be completed.');
      if (slot.startAt.getTime() > Date.now()) throw ApiError.conflict('That session has not happened yet.');

      if (noShow) {
        const closed = await InterviewSlot.updateOne({ _id: slotId, status: 'booked' }, { $set: { status: 'no_show', completedAt: new Date() } });
        if (closed.modifiedCount && slot.bookedBy) await User.updateOne({ _id: slot.bookedBy }, { $inc: { noShows: 1 } });
        return { slot: { _id: slotId, status: 'no_show' as const } };
      }
      if ((await markHeld(slotId)) && slot.bookedBy) {
        await notify({
          user: slot.bookedBy, actor: userId, kind: 'feedback_requested', ...placeFor(slot, 'mentee'), entityType: 'slot', entity: slotId,
          title: `How did your ${labelOf(slot)} go?`,
          body: 'Rate it and leave a note. It takes a minute and keeps quality honest.',
        });
      }
      return { slot: { _id: slotId, status: 'completed' as const } };
    },

    /**
     * Records what one side thought. The side comes from the session, never
     * from the request; it can be said once, and only after the session.
     */
    async review(userId: string, slotId: string, input: { scores: Record<string, number>; comments: string }) {
      const { slot, side, other } = await asParticipant(userId, slotId, 'You were not part of that session.');
      if (!feedbackOpen(slot)) throw ApiError.conflict('Feedback opens once the session is over.');
      const field = side === 'mentor' ? 'mentorFeedback' : 'menteeFeedback';
      if (slot[field]) throw ApiError.conflict('You have already left feedback for this session.');

      // Answered in full or not at all: a half-filled average is worse than none.
      const keys = rubricFor(slot.sessionType, side).map((criterion) => criterion.key);
      const missing = keys.filter((key) => typeof input.scores[key] !== 'number');
      if (missing.length > 0) throw ApiError.unprocessable('Rate every criterion before submitting.', { missing });
      // Only known criteria are stored, whatever else was sent.
      const scores = Object.fromEntries(keys.map((key) => [key, input.scores[key]]));
      const mean = keys.reduce((sum, key) => sum + scores[key], 0) / keys.length;

      const written = await InterviewSlot.updateOne(
        { _id: slotId, [field]: { $exists: false } },
        { $set: { [field]: { scores, comments: input.comments, submittedAt: new Date() } } }
      );
      if (written.modifiedCount === 0) throw ApiError.conflict('You have already left feedback for this session.');
      await markHeld(slotId);

      if (other) {
        // It counts towards the person being rated, not the one writing. A running sum, so a profile never has to add up.
        const rating = side === 'mentor' ? 'menteeRating' : 'mentorRating';
        await User.updateOne({ _id: other }, { $inc: { [`${rating}.sum`]: mean, [`${rating}.count`]: 1 } });
        await notify({
          user: other, actor: userId, kind: 'feedback_received', ...placeFor(slot, side === 'mentor' ? 'mentee' : 'mentor'), entityType: 'slot', entity: slotId,
          title: 'You have new session feedback',
          body: input.comments.slice(0, 160),
        });
      }
      await events.reviewed({ id: slotId, authorId: userId, side });
      return { feedback: { scores, comments: input.comments }, direction: side === 'mentor' ? 'mentor_to_mentee' : 'mentee_to_mentor' };
    },

    /** Withdraws an unbooked slot. Booked ones are cancelled, not deleted. */
    async withdraw(userId: string, slotId: string) {
      const deleted = await InterviewSlot.findOneAndDelete({ _id: slotId, mentor: userId, status: 'available' });
      if (!deleted) throw ApiError.conflict('That slot is either booked or not yours to remove.');
      return { deleted: true };
    },
  };
}
export type SessionService = ReturnType<typeof sessionService>;
