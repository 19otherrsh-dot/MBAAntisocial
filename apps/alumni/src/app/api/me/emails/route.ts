import { z } from 'zod';
import { ok } from '@campus/core/api/handler';
import User from '@campus/core/models/User';
import { memberRoute } from '@/lib/member';

/** Whether the app may email them about things of their own: tickets, membership, requests. The college's news is a separate yes, with its own record. */
export const GET = memberRoute({}, async ({ actor }) => ok({ email: (await User.findById(actor.id).select('notificationPrefs').lean())?.notificationPrefs?.email !== false }));
export const PATCH = memberRoute({ body: z.object({ email: z.boolean() }), rateLimit: 'write' }, async ({ actor, body }) => {
  await User.updateOne({ _id: actor.id }, { $set: { 'notificationPrefs.email': body.email } });
  return ok(body);
});
