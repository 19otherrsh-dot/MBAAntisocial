import { instituteNames } from '@campus/core/institutes/directory';
import { BYLINE, seenFrom } from '@campus/core/membership/access';
import { route, ok, created, paginate, pageMeta } from '@campus/core/api/handler';
import { ApiError } from '@campus/core/api/errors';
import { createPostSchema, postActionSchema, feedQuerySchema } from '@/lib/validation';
import { award } from '@/lib/gamification';
import { notify } from '@campus/core/notifications';
import Post from '@campus/core/models/Post';
import { apartFrom } from '@campus/core/safety/blocks';
import { REACTION_KINDS, type ReactionKind } from '@campus/core/constants';
import type { IPost } from '@campus/core/models/Post';
import { sharedFeedOf } from '@campus/core/feed/reach';
import { feedFor, readablePost } from '@/lib/feed/access';

const AUTHOR_FIELDS = `name image ${BYLINE}`;

/**
 * One feed for every field, and for every college that shares it. Who may read
 * what is in `lib/feed/access.ts`.
 *
 * Ordered strictly by recency. There is no
 * engagement ranking on purpose: §16 rules out the comparison-driven feed
 * mechanics that make a highlight reel, and a small feed does not need
 * an algorithm to be worth reading.
 */
export const GET = route({ query: feedQuerySchema }, async ({ actor, query }) => {
  const { skip, limit } = paginate(query);

  const { filter: readable, open, apart } = await feedFor(actor, query.scope);
  const filter = query.category === 'all' ? readable : { ...readable, category: query.category };

  const [posts, total] = await Promise.all([
    Post.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('author', AUTHOR_FIELDS)
      .populate('comments.author', AUTHOR_FIELDS)
      .lean(),
    Post.countDocuments(filter),
  ]);
  const named = await withCollegeNames();

  return ok({
    posts: posts.map((post) => serialisePost(named(seenFrom(post.campus, withoutThem(post, apart))), actor.id)),
    open,
    pagination: pageMeta(query, total),
  });
});

export const POST = route({ body: createPostSchema, rateLimit: 'post' }, async ({ actor, body }) => {
  const post = await Post.create({
    author: actor.id,
    campus: actor.campus,
    batch: actor.batch,
    portal: actor.portal,
    content: body.content,
    category: body.category,
    links: body.links,
    // A page opened before the feed was closed may still offer everyone. It stays at the college then, for good.
    audience: body.audience === 'everyone' && !(await sharedFeedOf(actor.campus)) ? 'campus' : body.audience,
  });

  await award(actor.id, 'post_created', { entityType: 'post', entity: post._id });

  const populated = await Post.findById(post._id).populate('author', AUTHOR_FIELDS).lean();

  const named = await withCollegeNames();
  return created({ post: serialisePost(named(seenFrom(populated!.campus, populated!)), actor.id) });
});

export const PATCH = route({ body: postActionSchema, rateLimit: 'write' }, async ({ actor, body }) => {
  // Whoever can read it can answer it.
  const [post, apart] = await Promise.all([readablePost(actor, body.postId), apartFrom(actor.id)]);
  if (!post) throw ApiError.notFound('That post is not available.');

  switch (body.action) {
    case 'react': {
      const voters = post.reactions.get(body.reaction) ?? [];
      const index = voters.findIndex((id) => id.toString() === actor.id);

      if (index > -1) voters.splice(index, 1);
      else voters.push(actor.id as never);

      post.reactions.set(body.reaction, voters);
      post.markModified('reactions');
      await post.save();

      // Once per post: un-reacting and re-reacting cannot pay twice.
      if (index === -1 && post.author.toString() !== actor.id) {
        await award(actor.id, 'reaction_given', { entityType: 'post', entity: post._id });
      }

      return ok({ reaction: body.reaction, active: index === -1, count: voters.length });
    }

    case 'comment': {
      post.comments.push({ author: actor.id, content: body.content, markedUseful: false } as never);
      post.commentCount = post.comments.filter((c) => !c.hiddenAt && !c.heldAt).length;
      await post.save();

      if (post.author.toString() !== actor.id) {
        const added = post.comments[post.comments.length - 1];
        await award(actor.id, 'comment_posted', { entityType: 'comment', entity: added._id });
      }

      await notify({
        user: post.author,
        kind: 'post_reply',
        title: `${actor.name} replied to your post`,
        body: body.content.slice(0, 160),
        href: '/feed',
        entityType: 'post',
        entity: post._id,
        actor: actor.id,
      });

      const populated = await Post.findById(post._id)
        .populate('author', AUTHOR_FIELDS)
        .populate('comments.author', AUTHOR_FIELDS)
        .lean();

      const named = await withCollegeNames();
      return ok({ post: serialisePost(named(seenFrom(populated!.campus, withoutThem(populated!, apart))), actor.id) });
    }

    case 'mark_useful': {
      // Only the person who asked can say what answered it.
      if (post.author.toString() !== actor.id) {
        throw ApiError.forbidden('Only the poster can mark a reply as useful.');
      }

      const comment = post.comments.find((c) => String(c._id) === body.commentId);
      if (!comment) throw ApiError.notFound('That reply no longer exists.');

      // Marking your own reply useful paid you karma for talking to yourself.
      if (comment.author.toString() === actor.id) {
        throw ApiError.badRequest('You cannot mark your own reply as useful.');
      }

      comment.markedUseful = !comment.markedUseful;
      await post.save();

      if (comment.markedUseful) {
        await award(comment.author.toString(), 'answer_marked_useful', {
          entityType: 'comment',
          entity: comment._id,
        });
      }

      return ok({ commentId: String(comment._id), markedUseful: comment.markedUseful });
    }

    case 'resolve': {
      if (post.author.toString() !== actor.id) {
        throw ApiError.forbidden('Only the poster can close a question.');
      }
      post.resolvedAt = post.resolvedAt ? undefined : new Date();
      await post.save();
      return ok({ resolvedAt: post.resolvedAt ?? null });
    }

    case 'delete': {
      // Authors delete their own; moderators hide via the moderation endpoint,
      // which keeps the record for the report trail.
      if (post.author.toString() !== actor.id) {
        throw ApiError.forbidden('That is not your post.');
      }
      await post.deleteOne();
      return ok({ deleted: true });
    }
  }
});

/** A post without what people there is a block between have said under it. */
function withoutThem<T extends { comments?: unknown[]; commentCount?: number }>(post: T, apart: readonly unknown[]): T {
  const gone = new Set(apart.map(String));
  const comments = (post.comments ?? []).filter((comment) => !gone.has(String((comment as { author?: { _id?: unknown } | null }).author?._id)));
  return { ...post, comments, commentCount: (post.commentCount ?? 0) - ((post.comments?.length ?? 0) - comments.length) };
}

/** Lean post with reference and Map fields widened to cover populated documents. */
type LeanPost = Omit<IPost, 'author' | 'reactions' | 'comments'> & {
  _id: unknown;
  author: unknown;
  reactions?: unknown;
  comments?: unknown;
};

/** Posts can be shared across colleges, so everyone's college is shown by name. */
async function withCollegeNames() {
  const nameOf = await instituteNames();
  const named = <T extends { author?: unknown }>(item: T): T => {
    const author = item.author as { campus?: string } | null;
    return author?.campus ? { ...item, author: { ...author, campus: nameOf(author.campus) } } : item;
  };
  return <T extends { author: unknown; comments?: unknown }>(post: T): T =>
    ({ ...named(post), comments: ((post.comments as Array<{ author?: unknown }> | undefined) ?? []).map(named) });
}

function serialisePost(post: LeanPost, viewerId: string) {
  const reactions = toReactionMap(post.reactions);

  const counts = {} as Record<ReactionKind, number>;
  const mine = {} as Record<ReactionKind, boolean>;

  for (const kind of REACTION_KINDS) {
    const voters = reactions[kind] ?? [];
    counts[kind] = voters.length;
    mine[kind] = voters.includes(viewerId);
  }

  const comments = ((post.comments as Array<Record<string, unknown>>) ?? [])
    .filter((comment) => !comment.hiddenAt && !comment.heldAt)
    .map((comment) => ({ ...comment, _id: String(comment._id) }));

  return {
    ...post,
    _id: String(post._id),
    // Voter identities are not published; the feed only needs counts and
    // whether the viewer is among them.
    reactions: counts,
    myReactions: mine,
    comments,
    commentCount: comments.length,
    isOwn: String((post.author as { _id?: unknown })?._id ?? post.author) === viewerId,
  };
}

/** Lean documents surface Maps as plain objects; both shapes are handled. */
function toReactionMap(value: unknown): Record<string, string[]> {
  if (value instanceof Map) {
    return Object.fromEntries(
      [...value.entries()].map(([key, ids]) => [key, (ids as unknown[]).map(String)])
    );
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown[]>).map(([key, ids]) => [
        key,
        (ids ?? []).map(String),
      ])
    );
  }
  return {};
}
