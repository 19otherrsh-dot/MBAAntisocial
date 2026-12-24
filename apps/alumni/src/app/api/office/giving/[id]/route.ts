import { z } from 'zod';
import { ok, route } from '@campus/core/api/handler';
import { appealSchema, closeAppeal, openAppeal, updateAppeal } from '@campus/core/giving/office';

export const PATCH = route({ requireAlumniOffice: true, body: appealSchema, rateLimit: 'write' }, async ({ actor, params, body }) => {
  await updateAppeal(actor, params.id, body);
  return ok({ done: true });
});
export const POST = route({ requireAlumniOffice: true, body: z.object({ open: z.boolean() }), rateLimit: 'write' }, async ({ actor, params, body }) => {
  await (body.open ? openAppeal : closeAppeal)(actor, params.id);
  return ok({ done: true });
});
