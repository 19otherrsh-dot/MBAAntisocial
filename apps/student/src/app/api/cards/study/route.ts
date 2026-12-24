import { z } from 'zod';
import { ok, route } from '@campus/core/api/handler';
import { GRADES } from '@campus/core/cards/schedule';
import { answer, sitting } from '@campus/core/cards/service';
import { objectId } from '@campus/core/routes/schemas';
import { dayKey } from '@campus/core/time';
import { stableId } from '@/lib/game/ids';
import { award } from '@/lib/gamification';

export const GET = route({ query: z.object({ deck: objectId.optional() }) }, async ({ actor, query }) => ok(await sitting(actor, query.deck)));

/** One answer. Clearing everything that was waiting counts once a day. */
export const POST = route({ body: z.object({ card: objectId, grade: z.enum(GRADES) }), rateLimit: 'cards' }, async ({ actor, body }) => {
  const result = await answer(actor, body.card, body.grade);
  if (result.left === 0 && !result.again) await award(actor.id, 'cards_reviewed', { entityType: 'cards', entity: stableId(`cards:${actor.id}:${dayKey()}`) });
  return ok(result);
});
