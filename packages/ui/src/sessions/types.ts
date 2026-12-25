import type { SessionType, SlotStatus, UserRole } from '@campus/core/constants';
import type { SessionOrigin } from '@campus/core/sessions/origins';

export interface Person {
  _id: string;
  name: string;
  image?: string;
  course?: string;
  year?: number;
  batch?: string;
  role?: UserRole;
  mentorProfile?: { headline?: string };
  mentorRating?: { sum: number; count: number };
}
export interface Feedback {
  scores: Record<string, number>;
  comments: string;
}
/** A session as the API sends it. */
export interface Slot {
  _id: string;
  startAt: string;
  endAt: string;
  sessionType: SessionType;
  status: SlotStatus;
  origin: SessionOrigin;
  notes: string;
  meetingLink: string;
  bookingNote: string;
  cancellationReason?: string;
  mentor: Person;
  bookedBy?: Person;
  viewerRole: 'mentor' | 'mentee' | 'observer';
  /** Its time has passed and the viewer was there. */
  feedbackOpen: boolean;
  mentorFeedback?: Feedback;
  menteeFeedback?: Feedback;
}
export type SessionView = 'open' | 'bookings' | 'hosting';
