import { ok, route } from '@campus/core/api/handler';
import { checkedSchema, markChecked, saveSetup, setupSchema } from '@campus/core/giving/office';

export const PATCH = route({ requireAlumniOffice: true, body: setupSchema, rateLimit: 'write' }, async ({ actor, body }) => {
  await saveSetup(actor, body);
  return ok({ done: true });
});
/** The accountant has looked at a sample receipt. */
export const POST = route({ requireAlumniOffice: true, body: checkedSchema, rateLimit: 'write' }, async ({ actor, body }) => {
  await markChecked(actor, body);
  return ok({ done: true });
});
