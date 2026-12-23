import { ok, route } from '@campus/core/api/handler';
import { removeCv } from '@campus/core/referrals/cvs';
import { cvRoute } from '@campus/core/routes/referrals';
import { objectId } from '@campus/core/routes/schemas';

export const GET = cvRoute();
/** Plain `route`: taking back a CV must work even when nothing else here does. */
export const DELETE = route({ rateLimit: 'write' }, async ({ actor, params }) => {
  await removeCv(actor.id, objectId.parse(params.id));
  return ok({ deleted: true });
});
