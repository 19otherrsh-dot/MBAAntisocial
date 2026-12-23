import { createHmac } from 'node:crypto';
import { after } from 'next/server';
import { env } from '@/lib/env';
import User from '@/models/User';
import type { AnalyticsEvent } from './events';
import { PostHogSink, type AnalyticsSink } from './sinks';

/** Off unless a key is set. */
export const analyticsEnabled = Boolean(env.POSTHOG_KEY);

const configuredSink: AnalyticsSink | null = env.POSTHOG_KEY ? new PostHogSink(env.POSTHOG_KEY, env.POSTHOG_HOST) : null;

/** The same person is the same string every time, and nobody else can tell who. */
export function pseudonym(userId: string): string {
  return createHmac('sha256', env.AUTH_SECRET).update(`analytics/v1/${userId}`).digest('hex').slice(0, 32);
}

/** Looks the person up, honours their choice, and sends. Never throws. */
export async function deliver(sink: AnalyticsSink, userId: string, event: AnalyticsEvent, at = new Date()): Promise<void> {
  try {
    const user = await User.findById(userId).select('campus role analyticsOptOut').lean();
    if (!user || user.analyticsOptOut) return;
    await sink.send({ ...event, person: pseudonym(userId), campus: user.campus, role: user.role, at });
  } catch (error) {
    console.warn('[analytics] event dropped:', (error as Error).message);
  }
}

/**
 * Records one event, after the response has gone out, so analytics can never
 * slow down or fail the action being counted. Safe to call without awaiting.
 */
export async function track(userId: string, event: AnalyticsEvent): Promise<void> {
  const sink = configuredSink;
  if (!sink) return;
  const send = () => deliver(sink, userId, event);
  try {
    after(send);
  } catch {
    // Outside a request (a script, a scheduled job) there is no "after".
    await send();
  }
}
