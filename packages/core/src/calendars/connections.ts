import { CalendarConnection, CalendarEntry } from '../models/CalendarConnection';
import InterviewSlot from '../models/InterviewSlot';
import { open, seal } from '../security/secret-box';
import { PermissionGone, type CalendarProvider } from './provider';
import { queueCalendarSync } from './queue';
import { calendarProvider } from './registry';

export interface Access {
  provider: CalendarProvider;
  accessToken: string;
}

/** Marks the connection as needing them to connect again. */
export const markBroken = (userId: string) => CalendarConnection.updateOne({ user: userId }, { $set: { brokenAt: new Date() } });

/** A way into someone's calendar right now, or null when they have none that works. */
export async function accessTo(userId: string): Promise<Access | null> {
  const connection = await CalendarConnection.findOne({ user: userId, brokenAt: { $exists: false } }).select('+refreshToken').lean();
  const provider = connection && calendarProvider(connection.provider);
  if (!provider) return null;
  const held = open(connection.refreshToken);
  if (!held) {
    // The encryption key was changed.
    await markBroken(userId);
    return null;
  }
  try {
    const tokens = await provider.refresh(held);
    // Microsoft gives a new one each time and expects the old one to be dropped.
    if (tokens.refreshToken && tokens.refreshToken !== held) {
      await CalendarConnection.updateOne({ _id: connection._id }, { $set: { refreshToken: seal(tokens.refreshToken) } });
    }
    return { provider, accessToken: tokens.accessToken };
  } catch (error) {
    if (!(error instanceof PermissionGone)) throw error;
    await markBroken(userId);
    return null;
  }
}

export async function connect(userId: string, provider: CalendarProvider, refreshToken: string): Promise<void> {
  const before = await CalendarConnection.findOne({ user: userId }).select('provider').lean();
  // Another calendar entirely: what was written in the old one stays there, and is no longer ours to change.
  if (before && before.provider !== provider.id) await CalendarEntry.deleteMany({ user: userId });
  await CalendarConnection.updateOne({ user: userId }, { $set: { provider: provider.id, refreshToken: seal(refreshToken) }, $unset: { brokenAt: 1 } }, { upsert: true });
  // Sessions already booked belong in it too.
  const ahead = await InterviewSlot.find({ $or: [{ mentor: userId }, { bookedBy: userId }], status: 'booked', startAt: { $gt: new Date() } }).select('_id').limit(50).lean();
  for (const slot of ahead) await queueCalendarSync(String(slot._id));
}

export async function disconnect(userId: string): Promise<void> {
  const connection = await CalendarConnection.findOne({ user: userId }).select('+refreshToken').lean();
  if (!connection) return;
  const token = open(connection.refreshToken);
  // Best effort: being unable to reach Google is no reason to stay connected.
  if (token) await calendarProvider(connection.provider)?.revoke(token).catch((error) => console.error('[calendar] revoke failed:', String(error)));
  await Promise.all([CalendarConnection.deleteOne({ _id: connection._id }), CalendarEntry.deleteMany({ user: userId })]);
}
