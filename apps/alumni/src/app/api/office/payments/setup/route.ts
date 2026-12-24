import { created, ok, route } from '@campus/core/api/handler';
import { assertNothingStanding } from '@campus/core/giving/office';
import { billingSchema, connectAccount, disconnectAccount, keysSchema, paymentSetup, saveBilling } from '@campus/core/payments/account';

export const GET = route({ requireAlumniOffice: true }, async ({ actor }) => ok(await paymentSetup(actor.campus)));
/** Connects Razorpay. The answer holds the webhook secret, this once. */
export const POST = route({ requireAlumniOffice: true, body: keysSchema, rateLimit: 'paymentKeys' }, async ({ actor, body }) => created(await connectAccount(actor, body)));
export const PATCH = route({ requireAlumniOffice: true, body: billingSchema, rateLimit: 'write' }, async ({ actor, body }) => {
  await saveBilling(actor, body);
  return ok({ done: true });
});
export const DELETE = route({ requireAlumniOffice: true, rateLimit: 'write' }, async ({ actor }) => {
  await assertNothingStanding(actor.campus);
  await disconnectAccount(actor);
  return ok({ done: true });
});
