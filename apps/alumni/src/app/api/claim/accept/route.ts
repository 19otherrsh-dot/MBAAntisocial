import { z } from 'zod';
import { ok, route } from '@campus/core/api/handler';
import { languageHere } from '@campus/core/i18n/server';
import { claimAsMember } from '@/lib/joining/claims';
import { joiningFields } from '@/lib/joining/schemas';

export const POST = route({ anyCollege: true, body: z.object(joiningFields), rateLimit: 'write' }, async ({ actor, body }) =>
  ok(await claimAsMember(body.token, actor.id, { ...body, language: await languageHere() }))
);
