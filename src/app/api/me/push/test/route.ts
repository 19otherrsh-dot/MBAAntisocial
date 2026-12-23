import { route, ok } from '@/lib/api/handler';
import { ApiError } from '@/lib/api/errors';
import { deliverPush } from '@/lib/notify/push';
import { configuredPushSender } from '@/lib/push/sender';
import { MongoSubscriptionStore } from '@/lib/push/subscriptions';

/** "Did it work?" — sends the caller's own devices one notification. */
export const POST = route({ rateLimit: 'pushTest' }, async ({ actor }) => {
  const sender = configuredPushSender();
  if (!sender) throw new ApiError(503, 'push_unavailable', 'Phone notifications are not switched on for this campus yet.');
  const sent = await deliverPush(sender, new MongoSubscriptionStore(), actor.id, {
    title: 'Notifications are on',
    body: 'This is what a session reminder will look like.',
    href: '/profile',
    tag: 'test',
  });
  if (sent === 0) throw ApiError.conflict('No device could be reached. Turn notifications off and on again on this device.');
  return ok({ sent });
});
