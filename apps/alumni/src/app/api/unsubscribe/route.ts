import { z } from 'zod';
import { ok, publicRoute } from '@campus/core/api/handler';
import { unsubscribe, whoIsUnsubscribing } from '@/lib/mail/preferences';

const query = z.object({ token: z.string().max(2000) });

export const GET = publicRoute({ query, rateLimit: 'join' }, async ({ query: { token } }) => ok(await whoIsUnsubscribing(token)));

/** Also what a mail app calls from its own unsubscribe button, so the link is all it needs. Not limited: nobody should be refused this. */
export const POST = publicRoute({ query }, async ({ query: { token } }) => {
  await unsubscribe(token);
  return ok({ done: true });
});
