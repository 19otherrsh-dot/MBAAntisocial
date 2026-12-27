import { ok } from '@campus/core/api/handler';
import { portalForCourse } from '@campus/core/portals/studies';
import { offerSchema, ownOffer, saveOffer } from '@campus/core/mentoring/offers';
import { assertAlum } from '@/lib/help';
import { memberRoute } from '@/lib/member';

/** What an alum offers students, and the field they studied, whose roles they are most likely to know. */
export const GET = memberRoute({}, async ({ actor, member }) => ok({ ...(await ownOffer(actor.id, actor.campus)), field: portalForCourse(member.profile?.programme ?? '') }));

export const PATCH = memberRoute({ body: offerSchema, rateLimit: 'write' }, async ({ actor, body, member }) => {
  assertAlum(member);
  await saveOffer(actor.id, actor.campus, body);
  return ok({ done: true });
});
