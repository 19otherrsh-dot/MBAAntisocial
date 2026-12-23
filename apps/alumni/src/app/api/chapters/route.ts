import { z } from 'zod';
import { ok } from '@campus/core/api/handler';
import { memberRoute } from '@/lib/member';
import { listChapters, setChapter } from '@/lib/people/chapters';
import { objectId } from '@/lib/joining/schemas';

export const GET = memberRoute({}, async ({ member }) => ok({ chapters: await listChapters(member) }));

export const POST = memberRoute({ body: z.object({ id: objectId, joined: z.boolean() }), rateLimit: 'write' }, async ({ member, body }) => {
  await setChapter(member, body.id, body.joined);
  return ok({ done: true });
});
