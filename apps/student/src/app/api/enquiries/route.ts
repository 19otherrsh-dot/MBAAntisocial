import { created, publicRoute } from '@campus/core/api/handler';
import { enquirySchema } from '@campus/core/enquiries/form';
import { enquire } from '@campus/core/enquiries/service';

/** A college asking about the platform. Nobody has signed in yet. */
export const POST = publicRoute({ body: enquirySchema, rateLimit: 'enquiry' }, async ({ body }) => {
  await enquire(body);
  return created({ received: true });
});
