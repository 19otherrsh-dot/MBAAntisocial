import { z } from 'zod';
import { ok, route } from '@campus/core/api/handler';
import { decidePost, decideReply, hiddenPosts, POST_DECISIONS, reportedPosts } from '@/lib/feed/reports';
import { objectId } from '@/lib/joining/schemas';

const query = z.object({ show: z.enum(['waiting', 'hidden']).default('waiting') });
export const GET = route({ requireAlumniOffice: true, query }, async ({ actor, query: { show } }) => ok({ posts: await (show === 'hidden' ? hiddenPosts : reportedPosts)(actor.campus) }));

/** For whoever wrote it, when it is hidden. */
const message = z.string().trim().max(400).default('');
const body = z.union([
  z.object({ id: objectId, decision: z.enum(POST_DECISIONS), message }).strict(),
  z.object({ id: objectId, reply: objectId, hide: z.boolean(), message }).strict(),
]);
export const POST = route({ requireAlumniOffice: true, body, rateLimit: 'write' }, async ({ actor, body: asked }) => {
  if ('reply' in asked) await decideReply(actor, asked.id, asked.reply, asked.hide, asked.message);
  else await decidePost(actor, asked.id, asked.decision, asked.message);
  return ok({ done: true });
});
