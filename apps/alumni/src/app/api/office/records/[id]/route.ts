import { z } from 'zod';
import { ok, route } from '@campus/core/api/handler';
import { copyLink, deleteRecord, emailLink, recordSchema, updateRecord } from '@/lib/records/service';

export const PATCH = route({ requireAlumniOffice: true, body: recordSchema, rateLimit: 'write' }, async ({ actor, params, body }) => {
  await updateRecord(actor, params.id, body);
  return ok({ done: true });
});

export const DELETE = route({ requireAlumniOffice: true, rateLimit: 'write' }, async ({ actor, params }) => {
  await deleteRecord(actor, params.id);
  return ok({ done: true });
});

/** Gets this one person their link: by email, or to pass on. */
export const POST = route({ requireAlumniOffice: true, body: z.object({ send: z.boolean() }), rateLimit: 'write' }, async ({ actor, params, body }) =>
  ok(body.send ? await emailLink(actor, params.id) : await copyLink(actor, params.id))
);
