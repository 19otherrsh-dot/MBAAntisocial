import { created, ok } from '@campus/core/api/handler';
import { myOpenings, openingSchema, postOpening } from '@campus/core/referrals/service';
import { assertAlum } from '@/lib/help';
import { memberRoute } from '@/lib/member';

/** An alum's own openings, and who has asked about them. */
export const GET = memberRoute({}, async ({ actor }) => ok({ openings: await myOpenings(actor) }));

export const POST = memberRoute({ body: openingSchema, rateLimit: 'post' }, async ({ actor, body, member }) => {
  assertAlum(member);
  return created(await postOpening(actor, body));
});
