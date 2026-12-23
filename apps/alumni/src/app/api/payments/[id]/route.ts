import { ok } from '@campus/core/api/handler';
import { checkPayment } from '@campus/core/payments/settle';
import { memberRoute } from '@/lib/member';

/** Asks Razorpay whether this has been paid. What the browser thinks is not taken into account. */
export const POST = memberRoute({ rateLimit: 'payment' }, async ({ actor, params }) => ok(await checkPayment(actor.id, params.id)));
