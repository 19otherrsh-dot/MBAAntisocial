import { ok, route } from '@campus/core/api/handler';
import { finishLesson, finishSchema, openLesson } from '@campus/core/lessons/service';
import { dayKey } from '@campus/core/time';
import { stableId } from '@/lib/game/ids';
import { award } from '@/lib/gamification';

export const GET = route({}, async ({ actor, params }) => ok(await openLesson(actor, params.id)));

/** A finished lesson. It pays once a day, so sending it twice does no harm. */
export const POST = route({ body: finishSchema, rateLimit: 'lessons' }, async ({ actor, params, body }) => {
  const result = await finishLesson(actor, params.id, body);
  const paid = { entityType: 'lesson', entity: stableId(`lesson:${actor.id}:${params.id}:${dayKey()}`) };
  const done = await award(actor.id, 'lesson_done', paid);
  const perfect = result.right === result.asked ? await award(actor.id, 'lesson_perfect', paid) : null;
  return ok({ ...result, xp: done.amount + (perfect?.amount ?? 0) });
});
