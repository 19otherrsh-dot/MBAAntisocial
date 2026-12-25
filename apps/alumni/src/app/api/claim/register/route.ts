import { z } from 'zod';
import { created, publicRoute } from '@campus/core/api/handler';
import { languageHere } from '@campus/core/i18n/server';
import { newPassword } from '@campus/core/routes/schemas';
import { claimAsNewcomer } from '@/lib/joining/claims';
import { joiningFields } from '@/lib/joining/schemas';

const body = z.object({
  ...joiningFields,
  name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(80),
  email: z.union([z.literal(''), z.email('Enter an email address.').max(200)]).default('').transform((email) => email.toLowerCase()),
  password: newPassword,
});

export const POST = publicRoute({ body, rateLimit: 'join' }, async ({ body }) => created(await claimAsNewcomer(body.token, { ...body, language: await languageHere() })));
