import { z } from 'zod';
import { ok, route, type Actor } from '../api/handler';
import { MESSAGE_MAX, WHY_MAX } from '../moderation/limits';
import { answerLook, askAgain, ownHiding, waitingLooks, type Hideable } from '../moderation/hidings';

const objectId = z.string().regex(/^[0-9a-f]{24}$/i);

/** For whoever wrote what was hidden: what it was and why, and asking once for a second look. */
export const hiddenRoutes = (source: Hideable) => ({
  GET: route({}, async ({ actor, params }) => ok(await ownHiding(source, actor, objectId.parse(params.id)))),
  POST: route({ body: z.object({ why: z.string().trim().min(10, 'Say a little more, so that they know what to look at.').max(WHY_MAX) }), rateLimit: 'write' }, async ({ actor, params, body }) => {
    const id = objectId.parse(params.id);
    await askAgain(source, actor, id, body.why);
    return ok(await ownHiding(source, actor, id));
  }),
});

/** For the people who decide. `who` is what each app asks of them. */
export const lookRoutes = (source: Hideable, who: { requireModerator: true } | { requireAlumniOffice: true }) => ({
  GET: route(who, async ({ actor }: { actor: Actor }) => ok({ looks: await waitingLooks(source, actor) })),
  POST: route({ ...who, body: z.object({ id: objectId, putBack: z.boolean(), message: z.string().trim().max(MESSAGE_MAX).default('') }), rateLimit: 'write' }, async ({ actor, body }) => {
    await answerLook(source, actor, body.id, body.putBack, body.message);
    return ok({ done: true });
  }),
});
