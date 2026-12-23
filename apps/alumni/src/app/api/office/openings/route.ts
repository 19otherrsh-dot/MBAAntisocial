import { z } from 'zod';
import { ok, route } from '@campus/core/api/handler';
import { currentOpenings, takeDownOpening } from '@campus/core/referrals/service';
import { objectId } from '@campus/core/routes/schemas';

export const GET = route({ requireAlumniOffice: true }, async ({ actor }) => ok({ openings: await currentOpenings(actor.campus) }));
export const POST = route({ requireAlumniOffice: true, body: z.object({ id: objectId }), rateLimit: 'write' }, async ({ actor, body }) => {
  await takeDownOpening(actor, body.id);
  return ok({ done: true });
});
