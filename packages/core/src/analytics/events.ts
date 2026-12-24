import type { PointAction, UserRole } from '../constants';

/**
 * Everything product analytics may record, in one place.
 *
 * It is a closed list on purpose: an event that is not here does not compile,
 * and no event has a field that could hold a name, an email, a company, or
 * anything someone typed. Reviewing what leaves the platform means reading
 * this file.
 */
export const SCREENS = [
  'home', 'path', 'pipeline', 'companies', 'company', 'season', 'intel', 'offer-intel', 'black-book', 'jobs',
  'sessions', 'ai-interview', 'resume-roast', 'cv', 'practice', 'cards', 'tasks', 'comps', 'feed', 'messages', 'rooms', 'resources',
  'whisper-network', 'syndicate', 'leaderboard', 'campus', 'moderation', 'admin', 'profile', 'onboarding',
] as const;
export type Screen = (typeof SCREENS)[number];

export type AnalyticsEvent =
  | { name: 'screen_viewed'; props: { screen: Screen } }
  | { name: 'signed_up'; props: { method: 'password' | 'sso' } }
  | { name: 'onboarding_finished'; props: Record<string, never> }
  | { name: 'action_done'; props: { action: PointAction } }
  | { name: 'ai_limit_reached'; props: { limit: 'person' | 'campus' } }
  | { name: 'push_turned_on'; props: Record<string, never> }
  | { name: 'push_turned_off'; props: Record<string, never> };

/** An event as it leaves the platform. */
export interface OutgoingEvent {
  name: AnalyticsEvent['name'];
  props: AnalyticsEvent['props'];
  /** A keyed hash of the account id; not reversible without the server's secret. */
  person: string;
  campus: string;
  role: UserRole;
  at: Date;
}

/**
 * The screen a path belongs to, without ids or query strings: which company
 * someone is reading about is their business, that they used the page is ours.
 */
export function screenFor(pathname: string): Screen | null {
  const [first, second] = pathname.split('/').filter(Boolean);
  if (first === 'companies' && second) return 'company';
  return (SCREENS as readonly string[]).includes(first) && first !== 'company' ? (first as Screen) : null;
}
