import { ok, route } from '@campus/core/api/handler';
import { refundPayment, refundSchema } from '@campus/core/payments/office';

export const POST = route({ requireAlumniOffice: true, body: refundSchema, rateLimit: 'write' }, async ({ actor, params, body }) => {
  await refundPayment(actor, params.id, body);
  return ok({ done: true });
});
