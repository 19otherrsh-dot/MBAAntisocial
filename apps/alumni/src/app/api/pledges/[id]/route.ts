import { created, ok } from '@campus/core/api/handler';
import { giveNext, stopPledge } from '@campus/core/giving/give';
import { memberRoute } from '@/lib/member';

/** Pays the next part. */
export const POST = memberRoute({ rateLimit: 'booking' }, async ({ actor, params }) => created(await giveNext(actor, params.id)));
export const DELETE = memberRoute({ rateLimit: 'write' }, async ({ actor, params }) => {
  await stopPledge(actor, params.id);
  return ok({ done: true });
});
