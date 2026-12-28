import { z } from 'zod';
import { ok, paginationSchema, route } from '@campus/core/api/handler';
import { enquiries, forgetEnquiry, moveEnquiry, moveSchema, stateSchema } from '@campus/core/enquiries/service';

export const GET = route({ requireOperator: true, query: paginationSchema.extend({ state: stateSchema.optional() }) }, async ({ query }) => ok(await enquiries(query.state, query)));

export const PATCH = route({ requireOperator: true, body: moveSchema, rateLimit: 'write' }, async ({ body }) => {
  await moveEnquiry(body);
  return ok({ done: true });
});

export const DELETE = route({ requireOperator: true, query: z.object({ id: moveSchema.shape.id }), rateLimit: 'write' }, async ({ query }) => {
  await forgetEnquiry(query.id);
  return ok({ done: true });
});
