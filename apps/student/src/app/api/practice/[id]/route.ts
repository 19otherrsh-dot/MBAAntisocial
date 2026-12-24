import { z } from 'zod';
import { ok, route } from '@campus/core/api/handler';
import { arrive, cancelGroup, changeGroup, changeSchema, endGroup, groupPage, joinGroup, leaveGroup, startGroup } from '@campus/core/practice/service';
import { objectId } from '@campus/core/routes/schemas';

export const GET = route({}, async ({ actor, params }) => ok(await groupPage(actor, objectId.parse(params.id))));

const MOVES = { join: joinGroup, leave: leaveGroup, here: arrive, start: startGroup, end: endGroup, cancel: cancelGroup } as const;
const body = z.union([
  z.object({ action: z.enum(['join', 'leave', 'here', 'start', 'end', 'cancel']) }),
  z.object({ action: z.literal('change'), change: changeSchema }),
]);

export const PATCH = route({ body, rateLimit: 'write' }, async ({ actor, body, params }) => {
  const id = objectId.parse(params.id);
  if (body.action === 'change') await changeGroup(actor, id, body.change);
  else await MOVES[body.action](actor, id);
  return ok(await groupPage(actor, id));
});
