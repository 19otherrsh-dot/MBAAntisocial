import { created, ok, route } from '@campus/core/api/handler';
import { connectAccount, disconnectAccount, keysSchema } from '@campus/core/payments/account';

/** The separate account foreign gifts have to go into. */
export const POST = route({ requireAlumniOffice: true, body: keysSchema, rateLimit: 'paymentKeys' }, async ({ actor, body }) => created(await connectAccount(actor, body, 'foreign')));
export const DELETE = route({ requireAlumniOffice: true, rateLimit: 'write' }, async ({ actor }) => {
  await disconnectAccount(actor, 'foreign');
  return ok({ done: true });
});
