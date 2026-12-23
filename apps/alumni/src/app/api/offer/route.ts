import { ok } from '@campus/core/api/handler';
import { offerSchema, ownOffer, saveOffer } from '@campus/core/mentoring/offers';
import { assertAlum } from '@/lib/help';
import { memberRoute } from '@/lib/member';

/** What an alum offers students. */
export const GET = memberRoute({}, async ({ actor }) => ok(await ownOffer(actor.id, actor.campus)));

export const PATCH = memberRoute({ body: offerSchema, rateLimit: 'write' }, async ({ actor, body, member }) => {
  assertAlum(member);
  await saveOffer(actor.id, actor.campus, body);
  return ok({ done: true });
});
