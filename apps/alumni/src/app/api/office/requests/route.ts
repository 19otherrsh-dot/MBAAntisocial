import { z } from 'zod';
import { ok, route } from '@campus/core/api/handler';
import { approve, decline, queue } from '@/lib/joining/requests';
import { objectId } from '@/lib/joining/schemas';

export const GET = route({ requireAlumniOffice: true }, async ({ actor }) => ok({ requests: await queue(actor.campus) }));

export const POST = route({ requireAlumniOffice: true, body: z.object({ id: objectId, approve: z.boolean() }), rateLimit: 'write' }, async ({ actor, body }) => {
  if (body.approve) return ok(await approve(actor, body.id));
  await decline(actor, body.id);
  return ok({ url: null });
});
