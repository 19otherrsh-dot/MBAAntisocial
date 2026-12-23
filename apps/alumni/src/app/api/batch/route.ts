import { z } from 'zod';
import { ok } from '@campus/core/api/handler';
import { memberRoute } from '@/lib/member';
import { vouch, waitingInBatch } from '@/lib/joining/requests';
import { objectId } from '@/lib/joining/schemas';

export const GET = memberRoute({}, async ({ member }) => ok({ waiting: await waitingInBatch(member) }));

export const POST = memberRoute({ body: z.object({ id: objectId, known: z.boolean() }), rateLimit: 'write' }, async ({ member, body }) => {
  await vouch(member, body.id, body.known);
  return ok({ done: true });
});
