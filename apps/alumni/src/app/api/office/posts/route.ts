import { z } from 'zod';
import { ok, route } from '@campus/core/api/handler';
import { decideReport, reportedPosts } from '@/lib/feed/service';
import { objectId } from '@/lib/joining/schemas';

export const GET = route({ requireAlumniOffice: true }, async ({ actor }) => ok({ posts: await reportedPosts(actor.campus) }));
export const POST = route({ requireAlumniOffice: true, body: z.object({ id: objectId, keep: z.boolean() }), rateLimit: 'write' }, async ({ actor, body }) => {
  await decideReport(actor, body.id, body.keep);
  return ok({ done: true });
});
