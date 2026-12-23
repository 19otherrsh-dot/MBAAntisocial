import { z } from 'zod';
import { ok, route } from '@campus/core/api/handler';
import { CHUNK, MAX_CELL, MAX_COLUMNS, MAX_ROWS } from '@/lib/imports/limits';
import { addRows } from '@/lib/imports/service';

const body = z.object({
  from: z.number().int().min(0).max(MAX_ROWS),
  rows: z.array(z.array(z.string().max(MAX_CELL)).max(MAX_COLUMNS)).min(1).max(CHUNK),
});

export const POST = route({ requireAlumniOffice: true, body, rateLimit: 'importRows' }, async ({ actor, params, body }) => {
  await addRows(actor.campus, params.id, body.from, body.rows);
  return ok({ done: true });
});
