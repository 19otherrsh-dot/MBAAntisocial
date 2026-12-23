import { seenFrom } from '../membership/access';
import type { IInterviewSlot } from '../models/InterviewSlot';
import { rulesOf } from './origins';

export const MENTOR_FIELDS = 'name image year batch role specializations mentorProfile karma mentorRating badges memberships';
export const MENTEE_FIELDS = 'name image year batch memberships';

/**
 * A slot as it comes back from `.lean()`, with the reference fields widened:
 * `populate()` swaps them for full documents at runtime without changing the
 * static type, so both shapes have to be accepted here.
 */
export type PopulatedSlot = Omit<IInterviewSlot, 'mentor' | 'bookedBy' | 'mentorFeedback' | 'menteeFeedback'> & {
  _id: unknown;
  mentor: unknown;
  bookedBy?: unknown;
  mentorFeedback?: unknown;
  menteeFeedback?: unknown;
};

/** Whether someone who was there may say how it went. */
export function feedbackOpen(slot: Pick<IInterviewSlot, 'status' | 'origin' | 'endAt'>, now = new Date()): boolean {
  return slot.status === 'completed' || (slot.status === 'booked' && rulesOf(slot.origin).closesOnFeedback && slot.endAt <= now);
}

/**
 * Shapes a slot for the client and, critically, decides who may read which
 * feedback. Both parties see feedback written about them and feedback they
 * wrote; nobody else sees either.
 */
export function serialiseSlot(raw: PopulatedSlot, viewerId: string) {
  const slot = seenFrom(raw.campus, raw);
  const isMentor = extractId(slot.mentor) === viewerId;
  const isMentee = extractId(slot.bookedBy) === viewerId;
  const isParticipant = isMentor || isMentee;
  return {
    ...slot,
    _id: String(slot._id),
    // Bookkeeping, and nobody's business.
    holds: undefined,
    countedIn: undefined,
    origin: slot.origin ?? 'published',
    viewerRole: isMentor ? ('mentor' as const) : isMentee ? ('mentee' as const) : ('observer' as const),
    feedbackOpen: isParticipant && feedbackOpen(slot),
    // The guest's private context for the session is for the host only.
    bookingNote: isParticipant ? slot.bookingNote : '',
    mentorFeedback: isParticipant ? normaliseFeedback(slot.mentorFeedback) : undefined,
    menteeFeedback: isParticipant ? normaliseFeedback(slot.menteeFeedback) : undefined,
  };
}

function extractId(value: unknown): string | null {
  if (!value) return null;
  if (typeof value === 'object' && '_id' in value) return String((value as { _id: unknown })._id);
  return String(value);
}

/** Mongoose Maps do not survive `JSON.stringify`; convert to a plain object. */
function normaliseFeedback(feedback: unknown) {
  if (!feedback || typeof feedback !== 'object') return undefined;
  const record = feedback as { scores?: unknown; comments?: string; submittedAt?: Date };
  return {
    scores: record.scores instanceof Map ? Object.fromEntries(record.scores) : ((record.scores as Record<string, number> | undefined) ?? {}),
    comments: record.comments ?? '',
    submittedAt: record.submittedAt,
  };
}
