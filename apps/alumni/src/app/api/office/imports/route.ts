import { z } from 'zod';
import { created, ok, route } from '@campus/core/api/handler';
import { MAX_COLUMNS, MAX_ROWS } from '@/lib/imports/limits';
import { listImports, startImport } from '@/lib/imports/service';

export const GET = route({ requireAlumniOffice: true }, async ({ actor }) => ok({ imports: await listImports(actor.campus) }));

const body = z.object({
  fileName: z.string().trim().min(1).max(200),
  headers: z.array(z.string().max(200)).min(2).max(MAX_COLUMNS),
  rowCount: z.number().int().min(1).max(MAX_ROWS),
});
export const POST = route({ requireAlumniOffice: true, body, rateLimit: 'write' }, async ({ actor, body }) => created(await startImport(actor, body)));
