import { z } from 'zod';
import { ok, route, type Actor } from '../api/handler';
import {
  addGoal, checkIn, meet, moveProgramme, programmePage, programmeTimes, replyTo, reviewProgramme, setGoal,
} from '../mentoring/programmes';
import { PROGRAMME_MOVE_IDS } from '../mentoring/states';
import { objectId } from './schemas';

const words = (min: number, max: number, message: string) => z.string().trim().min(min, message).max(max);
const actionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('move'), move: z.enum(PROGRAMME_MOVE_IDS), reason: z.string().trim().max(500).default('') }),
  z.object({ action: z.literal('add_goal'), text: words(3, 200, 'Write a goal.') }),
  z.object({ action: z.literal('set_goal'), goal: objectId, change: z.enum(['done', 'not_done', 'remove']) }),
  z.object({ action: z.literal('check_in'), note: words(10, 1500, 'Say a little more.') }),
  z.object({ action: z.literal('reply'), checkIn: objectId, reply: words(2, 1500, 'Write a reply.') }),
  z.object({ action: z.literal('meet'), startAt: z.coerce.date(), note: z.string().trim().max(500).default('') }),
  z.object({ action: z.literal('review'), score: z.number().int().min(1, 'Pick a score.').max(5), comment: words(10, 2000, 'Say a little more.') }),
]);

/** One mentoring programme, for either app. Which side someone is on comes from the programme itself. */
export function programmeRoutes(admit: (actor: Actor) => void | Promise<void> = () => {}) {
  return {
    GET: route({ query: z.object({ times: z.literal('1').optional() }), rateLimit: 'directory' }, async ({ actor, params, query }) => {
      await admit(actor);
      const id = objectId.parse(params.id);
      return ok(query.times ? { times: await programmeTimes(actor, id) } : await programmePage(actor, id));
    }),
    PATCH: route({ body: actionSchema, rateLimit: 'write' }, async ({ actor, body, params }) => {
      await admit(actor);
      const id = objectId.parse(params.id);
      switch (body.action) {
        case 'move': await moveProgramme(actor, id, body.move, body.reason); break;
        case 'add_goal': await addGoal(actor, id, body.text); break;
        case 'set_goal': await setGoal(actor, id, body.goal, body.change); break;
        case 'check_in': await checkIn(actor, id, body.note); break;
        case 'reply': await replyTo(actor, id, body.checkIn, body.reply); break;
        case 'meet': await meet(actor, id, body); break;
        case 'review': await reviewProgramme(actor, id, { score: body.score, comment: body.comment }); break;
      }
      return ok(await programmePage(actor, id));
    }),
  };
}
