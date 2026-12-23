import { ok, route } from '@campus/core/api/handler';
import { periodSchema, reconcile } from '@campus/core/payments/office';

export const maxDuration = 60;

/** Compares Razorpay's list with ours. Not a GET, because it puts right what it finds. */
export const POST = route({ requireAlumniOffice: true, body: periodSchema, rateLimit: 'upload' }, async ({ actor, body }) => ok(await reconcile(actor, body)));
