import { z } from 'zod';
import { ok, route } from '@campus/core/api/handler';
import { contentSchema } from '@campus/core/cv/content';
import { formatFor, myCv, saveContent } from '@campus/core/cv/service';

/** The caller's own CV and its versions, with the format their college wants. Nobody else can read one. */
export const GET = route({}, async ({ actor }) => {
  const [cv, format] = await Promise.all([myCv(actor), formatFor(actor.campus)]);
  return ok({ ...cv, format, canSetFormat: actor.canReadReport });
});

const save = z.object({ content: contentSchema, revision: z.number().int().min(0) });
export const PUT = route({ body: save, rateLimit: 'write' }, async ({ actor, body }) => ok(await saveContent(actor, body.content, body.revision)));
