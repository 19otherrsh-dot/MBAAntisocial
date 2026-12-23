import { z } from 'zod';
import { created, ok, route } from '@campus/core/api/handler';
import { objectId } from '@/lib/joining/schemas';
import { archiveChapter, chapterSchema, createChapter } from '@/lib/people/chapters';

export const POST = route({ requireAlumniOffice: true, body: chapterSchema, rateLimit: 'write' }, async ({ actor, body }) => created(await createChapter(actor, body)));
export const DELETE = route({ requireAlumniOffice: true, query: z.object({ id: objectId }), rateLimit: 'write' }, async ({ actor, query }) => {
  await archiveChapter(actor, query.id);
  return ok({ done: true });
});
