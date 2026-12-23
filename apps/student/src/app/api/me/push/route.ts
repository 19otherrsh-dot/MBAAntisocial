import { z } from 'zod';
import { route, ok, created } from '@campus/core/api/handler';
import { ApiError } from '@campus/core/api/errors';
import { env } from '@campus/core/env';
import { track } from '@campus/core/analytics/track';
import { deviceLabel, isPushEndpoint } from '@campus/core/push/endpoint';
import { removeOwnSubscription, saveSubscription } from '@campus/core/push/subscriptions';
import PushSubscription from '@campus/core/models/PushSubscription';

const endpoint = z.string().max(1000).refine(isPushEndpoint, 'That is not a browser push address.');
const base64url = z.string().regex(/^[A-Za-z0-9_-]+=*$/);

const subscribeSchema = z.object({
  endpoint,
  keys: z.object({ p256dh: base64url.max(200), auth: base64url.max(100) }),
});

/** Whether push is available here, and the devices that have it on. */
export const GET = route({}, async ({ actor }) => {
  const devices = await PushSubscription.find({ user: actor.id }).sort({ createdAt: -1 }).select('label createdAt').lean();
  return ok({
    available: env.pushConfigured,
    publicKey: env.VAPID_PUBLIC_KEY ?? null,
    devices: devices.map((device) => ({ _id: String(device._id), label: device.label, addedAt: device.createdAt })),
  });
});

export const POST = route({ body: subscribeSchema, rateLimit: 'write' }, async ({ actor, body, request }) => {
  if (!env.pushConfigured) throw new ApiError(503, 'push_unavailable', 'Phone notifications are not switched on for this campus yet.');
  await saveSubscription(
    actor.id,
    { endpoint: body.endpoint, p256dh: body.keys.p256dh, auth: body.keys.auth },
    deviceLabel(request.headers.get('user-agent') ?? '')
  );
  await track(actor.id, { name: 'push_turned_on', props: {} });
  return created({ subscribed: true });
});

export const DELETE = route({ body: z.object({ endpoint }), rateLimit: 'write' }, async ({ actor, body }) => {
  await removeOwnSubscription(actor.id, body.endpoint);
  await track(actor.id, { name: 'push_turned_off', props: {} });
  return ok({ subscribed: false });
});
