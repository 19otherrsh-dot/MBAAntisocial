import { z } from 'zod';
import { created, ok } from '@campus/core/api/handler';
import { memberRoute } from '@/lib/member';
import { createPost, feedChoices, postSchema, readFeed } from '@/lib/feed/service';

const query = z.object({ audience: z.string().max(60).optional(), before: z.coerce.date().optional() });

export const GET = memberRoute({ query }, async ({ member, query }) =>
  ok({ ...(await readFeed(member, query)), ...(query.before ? {} : { choices: await feedChoices(member) }) })
);
export const POST = memberRoute({ body: postSchema, rateLimit: 'post' }, async ({ member, body }) => created(await createPost(member, body)));
