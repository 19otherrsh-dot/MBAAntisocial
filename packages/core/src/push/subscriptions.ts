import PushSubscription from '../models/PushSubscription';
import type { PushTarget } from './sender';

/** The devices a person can be reached on. */
export interface SubscriptionStore {
  forUser(userId: string): Promise<PushTarget[]>;
  remove(endpoint: string): Promise<void>;
}

/** More than anyone uses; stops one account collecting endpoints without end. */
export const MAX_DEVICES = 8;

export class MongoSubscriptionStore implements SubscriptionStore {
  async forUser(userId: string): Promise<PushTarget[]> {
    return PushSubscription.find({ user: userId }).select('endpoint p256dh auth').lean();
  }
  async remove(endpoint: string): Promise<void> {
    await PushSubscription.deleteOne({ endpoint });
  }
}

/**
 * Registers a device. Keyed by the device, not the person: when someone else
 * signs in on a shared laptop, it moves to them and stops showing the previous
 * person's notifications.
 */
export async function saveSubscription(userId: string, target: PushTarget, label: string): Promise<void> {
  await PushSubscription.updateOne(
    { endpoint: target.endpoint },
    { $set: { user: userId, p256dh: target.p256dh, auth: target.auth, label } },
    { upsert: true }
  );
  const extra = await PushSubscription.find({ user: userId }).sort({ createdAt: -1 }).skip(MAX_DEVICES).select('_id').lean();
  if (extra.length > 0) await PushSubscription.deleteMany({ _id: { $in: extra.map((row) => row._id) } });
}

export async function removeOwnSubscription(userId: string, endpoint: string): Promise<void> {
  await PushSubscription.deleteOne({ user: userId, endpoint });
}

/** Used when every session ends: a signed-out device must go quiet too. */
export async function removeAllSubscriptions(userId: string): Promise<void> {
  await PushSubscription.deleteMany({ user: userId });
}
