import { ok } from '@campus/core/api/handler';
import { closeOpening } from '@campus/core/referrals/service';
import { objectId } from '@campus/core/routes/schemas';
import { memberRoute } from '@/lib/member';

export const DELETE = memberRoute({ rateLimit: 'write' }, async ({ actor, params }) => {
  await closeOpening(actor, objectId.parse(params.id));
  return ok({ done: true });
});
