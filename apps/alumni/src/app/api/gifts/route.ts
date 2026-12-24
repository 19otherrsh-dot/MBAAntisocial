import { ok } from '@campus/core/api/handler';
import { changeGift, giftChangeSchema } from '@campus/core/giving/give';
import { myGiving } from '@campus/core/giving/read';
import { memberRoute } from '@/lib/member';

export const GET = memberRoute({}, async ({ actor }) => ok(await myGiving(actor.id, actor.campus)));
export const PATCH = memberRoute({ body: giftChangeSchema, rateLimit: 'write' }, async ({ actor, body }) => {
  await changeGift(actor, body);
  return ok({ done: true });
});
