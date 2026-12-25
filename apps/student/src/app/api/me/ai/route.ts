import { z } from 'zod';
import { recordChoice } from '@campus/core/alumni/consent';
import { ok, route } from '@campus/core/api/handler';
import User from '@campus/core/models/User';

/** Yes or no to the AI, which is another company's. Nothing is sent to it without a yes: see `lib/ai.ts`. */
export const PUT = route({ body: z.object({ allowed: z.boolean() }), rateLimit: 'write' }, async ({ actor, body: { allowed } }) => {
  const changed = await User.updateOne(
    { _id: actor.id, aiAllowedAt: { $exists: !allowed } },
    allowed ? { $set: { aiAllowedAt: new Date() } } : { $unset: { aiAllowedAt: 1 } }
  );
  if (changed.modifiedCount > 0) await recordChoice(actor.id, actor.campus, 'ai', allowed);
  return ok({ allowed });
});
