import type { Interval } from '../sessions/times';

/**
 * A calendar someone can connect. Everything that differs between Google and
 * Microsoft is behind this, so the rest of the code never asks which it is.
 * Supporting another is one more class and one more line in `registry`.
 */
export interface CalendarProvider {
  readonly id: CalendarId;
  /** As people know it. */
  readonly label: string;
  /** What its video calls are called. */
  readonly meetings: string;
  /** Where to send someone to say yes. */
  consentUrl(input: { state: string; challenge: string; redirectUri: string }): string;
  exchange(input: { code: string; verifier: string; redirectUri: string }): Promise<Tokens>;
  refresh(refreshToken: string): Promise<Tokens>;
  /** Hands the permission back, where the provider allows it. */
  revoke(refreshToken: string): Promise<void>;
  busy(accessToken: string, from: Date, to: Date): Promise<Interval[]>;
  create(accessToken: string, entry: Entry): Promise<Saved>;
  /** Null when the person has deleted it themselves. */
  update(accessToken: string, eventId: string, entry: Entry): Promise<Saved | null>;
  remove(accessToken: string, eventId: string): Promise<void>;
}

export const CALENDAR_IDS = ['google', 'microsoft'] as const;
export type CalendarId = (typeof CALENDAR_IDS)[number];

export interface Tokens {
  accessToken: string;
  /** Missing when the provider means the one already held to be kept. */
  refreshToken?: string;
}

export interface Entry extends Interval {
  /** The same entry always has the same key, so a retry never makes a second one. */
  key: string;
  title: string;
  description: string;
  location: string;
  /** Ask for a video call to go with it. */
  wantsMeeting: boolean;
}

export interface Saved {
  eventId: string;
  /** Where to join, when a video call was made. */
  joinUrl: string;
}

/** The person took their permission back, or it ran out. Trying again will not help; connecting again will. */
export class PermissionGone extends Error {}

export type Fetch = typeof fetch;
const TIMEOUT_MS = 10_000;

/** One JSON request, with a time limit and errors worth logging. Statuses in `expected` are returned, not thrown. */
export async function request(
  fetcher: Fetch,
  url: string,
  init: { method?: string; accessToken?: string; json?: unknown; form?: Record<string, string>; headers?: Record<string, string>; expected?: number[] } = {}
): Promise<{ status: number; body: Record<string, unknown> }> {
  const response = await fetcher(url, {
    method: init.method ?? (init.json || init.form ? 'POST' : 'GET'),
    headers: {
      ...(init.accessToken ? { Authorization: `Bearer ${init.accessToken}` } : {}),
      ...(init.json ? { 'Content-Type': 'application/json' } : {}),
      ...init.headers,
    },
    body: init.json ? JSON.stringify(init.json) : init.form ? new URLSearchParams(init.form) : undefined,
    signal: AbortSignal.timeout(TIMEOUT_MS),
    redirect: 'error',
  });
  const text = await response.text();
  let body: Record<string, unknown> = {};
  try {
    body = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    // Not every error page is JSON. The status says enough.
  }
  if (response.ok || init.expected?.includes(response.status)) return { status: response.status, body };
  // `invalid_grant` is how both say the person has disconnected the app.
  if (response.status === 401 || body.error === 'invalid_grant') throw new PermissionGone(`${new URL(url).hostname} refused the permission`);
  // Never the body: it can hold what was sent.
  throw new Error(`${new URL(url).hostname} answered ${response.status}`);
}

export function tokensFrom(body: Record<string, unknown>): Tokens {
  if (typeof body.access_token !== 'string') throw new Error('No access token in the answer');
  return { accessToken: body.access_token, ...(typeof body.refresh_token === 'string' ? { refreshToken: body.refresh_token } : {}) };
}

/** Only ever hand on a link that is safe to put in front of someone. */
export const safeLink = (value: unknown): string => (typeof value === 'string' && value.startsWith('https://') && value.length <= 500 ? value : '');
