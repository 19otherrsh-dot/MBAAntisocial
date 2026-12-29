'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { leave } from '@/lib/client/leave';
import { useApiQuery } from '@campus/ui/client/hooks';
import type { SessionType, UserRole } from '@campus/core/constants';
import type { HelpGiven } from '@campus/core/reputation/levels';
import type { PortalId } from '@campus/core/portals';

/**
 * The signed-in user's live figures.
 *
 * These deliberately come from `/api/me` rather than the session token: a JWT
 * is only reissued at sign-in, so points, karma, and streak stored on it would
 * be frozen at whatever they were that day. One fetch at shell mount keeps
 * every counter in the UI honest.
 */
export interface MentorProfile {
  acceptingBookings: boolean;
  offers: SessionType[];
  weeklyCapacity: number;
  headline: string;
  companies: string[];
}

export interface NotificationPrefs {
  sessionReminders: boolean;
  deadlineReminders: boolean;
  feedComments: boolean;
  digest: boolean;
  email: boolean;
}

export interface Me {
  id: string;
  name: string;
  email: string;
  image: string;
  /** The college being looked at, by name. */
  campus: string;
  /** The fields of study that college has. */
  portals: readonly PortalId[];
  /** Every college they belong to. More than one shows a switcher. */
  colleges: Array<{ id: string; name: string; role: UserRole; active: boolean }>;
  isOperator: boolean;
  batch: string;
  portal: PortalId;
  course: string;
  department: string;
  years: number;
  year: number;
  senior: boolean;
  role: UserRole;
  bio: string;
  specializations: string[];
  mentorProfile: MentorProfile;
  canMentor: boolean;
  canPostReferrals: boolean;
  /** Referrals are posted in the college's alumni app instead of here. */
  referralsMoved: boolean;
  /** Whether this person can ask the college's alumni for help here. */
  canAskAlumni: boolean;
  help: HelpGiven;
  analyticsAvailable: boolean;
  analyticsOptOut: boolean;
  points: number;
  karma: number;
  streak: number;
  longestStreak: number;
  badges: string[];
  mentorRating: number | null;
  mentorRatingCount: number;
  menteeRating: number | null;
  menteeRatingCount: number;
  sessionsHosted: number;
  sessionsAttended: number;
  leaderboardOptIn: boolean;
  /** The hour they asked to be reminded of a lesson at, or null. */
  practiceAt: number | null;
  notificationPrefs: NotificationPrefs;
  honorCodeAcceptedAt: string | null;
  /** Whether they said yes to what they give the AI going to the company that runs it. */
  aiAllowed: boolean;
  aiAvailable: boolean;
  onboardedAt: string | null;
  joinedAt: string;
}

interface CheckIn {
  streak: number;
  isNewDay: boolean;
  milestone: number | null;
  graceUsed: boolean;
}

interface MeResponse {
  user: Me;
  unreadNotifications: number;
  unreadMessages: number;
  checkIn: CheckIn;
}

interface MeApi {
  me: Me | null;
  /** Why it is not here, when it did not come. Every page waits for it. */
  problem: string | null;
  /** Known from the first draw, before the rest of the account is here. */
  role: UserRole | null;
  loading: boolean;
  unread: number;
  unreadMessages: number;
  checkIn: CheckIn | null;
  refresh: () => Promise<void>;
  /** Applies a local patch so the shell updates without a round trip. */
  patch: (changes: Partial<Me>) => void;
  setUnread: (count: number) => void;
  setUnreadMessages: (count: number) => void;
}

const MeContext = createContext<MeApi | null>(null);

export function useMe(): MeApi {
  const context = useContext(MeContext);
  if (!context) throw new Error('useMe must be used within <MeProvider>');
  return context;
}

export function MeProvider({ children, role: startsAs }: { children: React.ReactNode; role: UserRole | null }) {
  /*
   * Built on `useApiQuery` so the fetch, abort, and settle logic lives in one
   * place. Local overrides sit on top of the fetched value, which lets an edit
   * elsewhere in the app update the shell immediately without a round trip and
   * without the provider copying server state into its own `useState` via an
   * effect.
   */
  const { data, error, loading, refetch } = useApiQuery<MeResponse>('/api/me');

  // The session ended somewhere else — signed out everywhere, a password
  // change, a suspension. Clear this device's cookie too and go to sign-in.
  useEffect(() => {
    let leaving = false;
    const onUnauthorized = () => {
      if (leaving) return;
      leaving = true;
      void leave('/login?error=session_ended', { sessionAlive: false });
    };
    window.addEventListener('api:unauthorized', onUnauthorized);
    return () => window.removeEventListener('api:unauthorized', onUnauthorized);
  }, []);

  const [overrides, setOverrides] = useState<Partial<Me>>({});
  const [unreadOverride, setUnreadOverride] = useState<number | null>(null);
  const [unreadMessagesOverride, setUnreadMessagesOverride] = useState<number | null>(null);

  const me = useMemo(() => {
    if (!data) return null;
    return { ...data.user, ...overrides };
  }, [data, overrides]);

  const refresh = useCallback(async () => {
    // Server state supersedes anything applied locally.
    setOverrides({});
    setUnreadOverride(null);
    setUnreadMessagesOverride(null);
    refetch();
  }, [refetch]);

  const patch = useCallback((changes: Partial<Me>) => {
    setOverrides((current) => ({ ...current, ...changes }));
  }, []);

  const setUnread = useCallback((count: number) => setUnreadOverride(count), []);
  const setUnreadMessages = useCallback(
    (count: number) => setUnreadMessagesOverride(Math.max(0, count)),
    []
  );

  const unread = unreadOverride ?? data?.unreadNotifications ?? 0;

  const value = useMemo<MeApi>(
    () => ({
      me,
      problem: data ? null : error,
      role: me?.role ?? startsAs,
      loading,
      unread,
      unreadMessages: unreadMessagesOverride ?? data?.unreadMessages ?? 0,
      checkIn: data?.checkIn ?? null,
      refresh,
      patch,
      setUnread,
      setUnreadMessages,
    }),
    [me, error, startsAs, loading, unread, unreadMessagesOverride, data, refresh, patch, setUnread, setUnreadMessages]
  );

  return <MeContext.Provider value={value}>{children}</MeContext.Provider>;
}
