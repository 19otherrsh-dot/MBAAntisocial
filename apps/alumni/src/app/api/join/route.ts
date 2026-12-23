import { z } from 'zod';
import { ok, publicRoute } from '@campus/core/api/handler';
import { consume } from '@campus/core/api/rate-limit';
import { requestToJoin } from '@/lib/joining/requests';
import { detailFields } from '@/lib/joining/schemas';

const body = z.object({
  slug: z.string().max(80),
  name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(80),
  email: z.email('Enter an email address.').max(200).transform((email) => email.toLowerCase()),
  ...detailFields,
});

export const POST = publicRoute({ body, rateLimit: 'join' }, async ({ body: { slug, ...details } }) => {
  // However many people ask, one mailbox is only ever sent a few of these.
  await consume('authEmail', `join:${details.email}`);
  return ok(await requestToJoin(slug, details));
});
