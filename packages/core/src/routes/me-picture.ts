import { z } from 'zod';
import { removePicture, setPicture } from '../account/picture';
import { ok, route } from '../api/handler';

/** The picture beside someone's name. It has been sent to the file store by now, and `upload` says which it is. */
export const putPicture = route({ body: z.object({ upload: z.string().regex(/^[0-9a-f]{24}$/i) }), rateLimit: 'write' }, async ({ actor, body }) => ok({ image: await setPicture(actor, body.upload) }));

export const deletePicture = route({ rateLimit: 'write' }, async ({ actor }) => {
  await removePicture(actor);
  return ok({ image: '' });
});
