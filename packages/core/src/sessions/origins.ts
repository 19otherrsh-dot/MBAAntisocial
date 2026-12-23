import type { SessionSide, SlotStatus } from '../constants';
import type { AppId } from '../models/Institute';

/** Where someone goes to deal with a session: which app, and which page of it. */
export interface Place {
  app: AppId;
  href: string;
}

/**
 * The ways a session comes about. Each says what its own rules are, so the
 * booking code never asks which kind it is holding. A new way is a new entry.
 */
interface OriginRules {
  /** What becomes of the time when the guest pulls out: back on offer, or simply free again. */
  afterGuestCancels: Extract<SlotStatus, 'available' | 'cancelled'>;
  /**
   * Whether it counts as held once its time has passed and someone says how it
   * went, without the host closing it first. Busy people forget to press buttons.
   */
  closesOnFeedback: boolean;
  /** Where each side looks after it. */
  places: Record<SessionSide, Place>;
}

const BOOKINGS: Place = { app: 'student', href: '/sessions?view=bookings' };

export const ORIGINS = {
  published: {
    afterGuestCancels: 'available',
    closesOnFeedback: false,
    places: { mentor: { app: 'student', href: '/sessions?view=hosting' }, mentee: BOOKINGS },
  },
  office_hours: {
    afterGuestCancels: 'cancelled',
    closesOnFeedback: true,
    places: { mentor: { app: 'alumni', href: '/help' }, mentee: BOOKINGS },
  },
} as const satisfies Record<string, OriginRules>;
export type SessionOrigin = keyof typeof ORIGINS;
export const SESSION_ORIGINS = Object.keys(ORIGINS) as SessionOrigin[];
/** Sessions from before there was more than one way have no origin recorded. */
export const rulesOf = (origin: SessionOrigin | undefined): OriginRules => ORIGINS[origin ?? 'published'];
