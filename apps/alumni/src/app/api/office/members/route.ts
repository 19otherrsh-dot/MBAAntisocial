import { z } from 'zod';
import { created, ok, route } from '@campus/core/api/handler';
import { giveMembership, giveSchema, listMembers, membersQuery, takeBackTerm } from '@campus/core/dues/service';
import { objectId } from '@campus/core/routes/schemas';

export const GET = route({ requireAlumniOffice: true, query: membersQuery }, async ({ actor, query }) => ok(await listMembers(actor.campus, query)));
export const POST = route({ requireAlumniOffice: true, body: giveSchema, rateLimit: 'write' }, async ({ actor, body }) => {
  await giveMembership(actor, body);
  return created({ done: true });
});
export const DELETE = route({ requireAlumniOffice: true, query: z.object({ id: objectId, term: objectId }), rateLimit: 'write' }, async ({ actor, query }) => {
  await takeBackTerm(actor, query.id, query.term);
  return ok({ done: true });
});
