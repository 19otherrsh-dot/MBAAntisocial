import { z } from 'zod';
import { ok } from '@campus/core/api/handler';
import { memberRoute } from '@/lib/member';
import { likePost, readPost, removePost, removeReply, replySchema, replyTo, reportPost } from '@/lib/feed/service';
import { objectId } from '@/lib/joining/schemas';

const body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('like'), liked: z.boolean() }),
  z.object({ action: z.literal('reply'), ...replySchema.shape }),
  z.object({ action: z.literal('remove_reply'), replyId: objectId }),
  z.object({ action: z.literal('report'), reason: z.string().trim().min(3, 'Say what is wrong.').max(300) }),
]);

export const GET = memberRoute({}, async ({ member, params }) => ok(await readPost(member, objectId.parse(params.id))));

export const PATCH = memberRoute({ body, rateLimit: 'write' }, async ({ member, params: { id }, body }) => {
  switch (body.action) {
    case 'like':
      return ok(await likePost(member, id, body.liked));
    case 'reply':
      return ok(await replyTo(member, id, body.text));
    case 'remove_reply':
      return ok(await removeReply(member, id, body.replyId));
    case 'report':
      await reportPost(member, id, body.reason);
      return ok({ done: true });
  }
});

export const DELETE = memberRoute({ rateLimit: 'write' }, async ({ member, params }) => {
  await removePost(member, params.id);
  return ok({ done: true });
});
