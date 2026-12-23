import { z } from 'zod';
import { created, ok, route } from '@campus/core/api/handler';
import { ownRequest, requestAsMember } from '@/lib/joining/requests';
import { detailFields } from '@/lib/joining/schemas';

/** For someone the college has not confirmed yet. The only thing here they can use, besides leaving. */
export const GET = route({}, async ({ actor }) => ok(await ownRequest(actor)));
export const POST = route({ body: z.object(detailFields), rateLimit: 'authEmail' }, async ({ actor, body }) => {
  await requestAsMember(actor, body);
  return created({ done: true });
});
