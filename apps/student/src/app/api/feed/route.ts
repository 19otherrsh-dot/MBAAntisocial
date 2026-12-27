import { created, ok, route } from '@campus/core/api/handler';
import { deletePost, markUseful, react, readFeed, reply, toggleResolved, writePost } from '@/lib/feed/service';
import { createPostSchema, feedQuerySchema, postActionSchema } from '@/lib/validation';

/**
 * One feed for every field, and for every college that shares it. Who may read
 * what is in `lib/feed/access.ts`, and what can be done in `lib/feed/service.ts`.
 *
 * Ordered strictly by recency. There is no engagement ranking on purpose: §16
 * rules out the comparison-driven feed mechanics that make a highlight reel.
 */
export const GET = route({ query: feedQuerySchema }, async ({ actor, query }) => ok(await readFeed(actor, query)));

export const POST = route({ body: createPostSchema, rateLimit: 'post' }, async ({ actor, body }) => created({ post: await writePost(actor, body) }));

export const PATCH = route({ body: postActionSchema, rateLimit: 'write' }, async ({ actor, body }) => {
  switch (body.action) {
    case 'react': return ok(await react(actor, body.postId, body.reaction));
    case 'comment': return ok(await reply(actor, body.postId, body.content));
    case 'mark_useful': return ok(await markUseful(actor, body.postId, body.commentId));
    case 'resolve': return ok(await toggleResolved(actor, body.postId));
    case 'delete': return ok(await deletePost(actor, body.postId));
  }
});
