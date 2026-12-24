import { ok, route } from '@campus/core/api/handler';
import { donorSchema } from '@campus/core/giving/donor';
import { changeDonor } from '@campus/core/giving/office';

export const PATCH = route({ requireAlumniOffice: true, body: donorSchema, rateLimit: 'write' }, async ({ actor, params, body }) => {
  await changeDonor(actor, params.id, body);
  return ok({ done: true });
});
