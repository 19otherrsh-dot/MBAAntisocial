import { z } from 'zod';
import { created, ok } from '@campus/core/api/handler';
import { addPhoto, askToRemove, listPhotos, removeOwnPhoto } from '@campus/core/events/photos';
import { objectId } from '@campus/core/routes/schemas';
import { memberRoute } from '@/lib/member';

export const GET = memberRoute({ query: z.object({ before: z.coerce.date().optional() }) }, async ({ member, params, query }) => ok(await listPhotos(member, params.id, query.before)));
export const POST = memberRoute({ body: z.object({ upload: objectId }), rateLimit: 'photos' }, async ({ member, params, body }) => {
  await addPhoto(member, params.id, body.upload);
  return created({ done: true });
});
/** Someone in a photo asking for it to come down. */
export const PATCH = memberRoute({ body: z.object({ id: objectId }), rateLimit: 'report' }, async ({ member, params, body }) => {
  await askToRemove(member, params.id, body.id);
  return ok({ done: true });
});
export const DELETE = memberRoute({ query: z.object({ id: objectId }), rateLimit: 'write' }, async ({ member, params, query }) => {
  await removeOwnPhoto(member, params.id, query.id);
  return ok({ done: true });
});
