import { z } from 'zod';
import { created, ok, route } from '@campus/core/api/handler';
import { closePlan, createPlan, listPlans, planSchema } from '@campus/core/dues/service';
import { objectId } from '@campus/core/routes/schemas';

export const GET = route({ requireAlumniOffice: true }, async ({ actor }) => ok({ plans: await listPlans(actor.campus) }));
export const POST = route({ requireAlumniOffice: true, body: planSchema, rateLimit: 'write' }, async ({ actor, body }) => created(await createPlan(actor, body)));
export const DELETE = route({ requireAlumniOffice: true, query: z.object({ id: objectId }), rateLimit: 'write' }, async ({ actor, query }) => {
  await closePlan(actor, query.id);
  return ok({ done: true });
});
