import { ok, route } from '@campus/core/api/handler';
import { checkPayment } from '@campus/core/payments/settle';

/** Asks Razorpay whether this has been paid. What the browser thinks is not taken into account. */
export const POST = route({ requireAdmin: true, rateLimit: 'payment' }, async ({ actor, params }) => ok(await checkPayment(actor.id, params.id)));
