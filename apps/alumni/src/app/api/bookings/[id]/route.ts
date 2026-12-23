import { ok } from '@campus/core/api/handler';
import { cancelBooking, payFor } from '@campus/core/events/booking';
import { memberRoute } from '@/lib/member';

/** The payment to make for places being held. */
export const POST = memberRoute({ rateLimit: 'booking' }, async ({ member, params }) => ok({ payment: await payFor(member, params.id) }));
export const DELETE = memberRoute({ rateLimit: 'write' }, async ({ member, params }) => ok(await cancelBooking(member, params.id)));
