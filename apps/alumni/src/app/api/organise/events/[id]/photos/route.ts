import { z } from 'zod';
import { ok } from '@campus/core/api/handler';
import { decidePhoto, hiddenPhotos } from '@campus/core/events/photos';
import { objectId } from '@campus/core/routes/schemas';
import { organiserRoute } from '@/lib/organiser';

export const GET = organiserRoute({}, async ({ organiser, params }) => ok({ photos: await hiddenPhotos(organiser, params.id) }));
export const POST = organiserRoute({ body: z.object({ id: objectId, keep: z.boolean() }), rateLimit: 'write' }, async ({ organiser, params, body }) => {
  await decidePhoto(organiser, params.id, body.id, body.keep);
  return ok({ done: true });
});
