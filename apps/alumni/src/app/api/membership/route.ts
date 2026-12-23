import { z } from 'zod';
import { ok } from '@campus/core/api/handler';
import { myMembership, replaceCard, takePlan } from '@campus/core/dues/service';
import { objectId } from '@campus/core/routes/schemas';
import { memberRoute } from '@/lib/member';

export const GET = memberRoute({}, async ({ member }) => ok(await myMembership(member)));
export const POST = memberRoute({ body: z.object({ plan: objectId }), rateLimit: 'booking' }, async ({ member, body }) => ok(await takePlan(member, body.plan)));
/** A new card, which stops the old one working. */
export const PATCH = memberRoute({ rateLimit: 'write' }, async ({ actor }) => {
  await replaceCard(actor.campus, actor.id);
  return ok({ done: true });
});
