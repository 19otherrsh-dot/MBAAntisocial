import { ok, route } from '@campus/core/api/handler';
import { groupPage, rate, ratingsSchema } from '@campus/core/practice/service';
import { objectId } from '@campus/core/routes/schemas';
import { award } from '@/lib/gamification';

export const POST = route({ body: ratingsSchema, rateLimit: 'write' }, async ({ actor, body, params }) => {
  const id = objectId.parse(params.id);
  const alsoDone = await rate(actor, id, body);
  const about = { entityType: 'practice', entity: id };
  await Promise.all([award(actor.id, 'peer_feedback', about), ...[actor.id, ...alsoDone].map((person) => award(person, 'practice_done', about))]);
  return ok(await groupPage(actor, id));
});
