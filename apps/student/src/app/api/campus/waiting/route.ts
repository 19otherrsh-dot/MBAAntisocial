import { ok, route } from '@campus/core/api/handler';
import { membersOf } from '@campus/core/membership/access';
import User from '@campus/core/models/User';
import { looksWaiting } from '@campus/core/moderation/hidings';
import { casesWaiting } from '@/lib/moderation/queue';

/**
 * How much is waiting for whoever is asking, as numbers only. Everyone may ask,
 * and gets nothing for what is not theirs to do. What the numbers are about
 * stays behind the pages themselves, and their second step.
 */
export const GET = route({}, async ({ actor }) => {
  const [reports, looks, alumni] = await Promise.all([
    actor.canModerate ? casesWaiting(actor.campus) : 0,
    actor.canModerate ? looksWaiting(actor.campus, 'student') : 0,
    actor.isAdmin ? User.countDocuments(membersOf(actor.campus, { unconfirmedAlum: true })) : 0,
  ]);
  return ok({ reports, looks, alumni });
});
