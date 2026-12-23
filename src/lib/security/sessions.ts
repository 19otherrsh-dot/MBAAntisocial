import User from '@/models/User';
import StepUp from '@/models/StepUp';
import { removeAllSubscriptions } from '@/lib/push/subscriptions';

/**
 * Ends every session a person has, on every device, including the caller's.
 * Sessions are signed tokens with no server-side list, so this works by
 * refusing any token issued before now (see `resolveActor` in the route
 * wrapper), dropping any step-up grants, and silencing its devices — a lost
 * phone must not keep showing notifications.
 */
export async function revokeAllSessions(userId: string): Promise<void> {
  await User.updateOne({ _id: userId }, { $set: { sessionsRevokedAt: new Date() } });
  await Promise.all([StepUp.deleteMany({ user: userId }), removeAllSubscriptions(userId)]);
}
