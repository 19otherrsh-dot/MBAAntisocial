import { z } from 'zod';
import { created, ok, route } from '@campus/core/api/handler';
import { objectId } from '@/lib/joining/schemas';
import { deleteSegment, listSegments, saveSegment, segmentSchema } from '@/lib/records/segments';

export const GET = route({ requireAlumniOffice: true }, async ({ actor }) => ok({ segments: await listSegments(actor.campus) }));
export const POST = route({ requireAlumniOffice: true, body: segmentSchema, rateLimit: 'write' }, async ({ actor, body }) => created(await saveSegment(actor, body)));
export const DELETE = route({ requireAlumniOffice: true, query: z.object({ id: objectId }), rateLimit: 'write' }, async ({ actor, query }) => {
  await deleteSegment(actor.campus, query.id);
  return ok({ done: true });
});
