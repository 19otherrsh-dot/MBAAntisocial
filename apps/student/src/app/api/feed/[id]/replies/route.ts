import { z } from 'zod';
import { ok, route } from '@campus/core/api/handler';
import { readReplies } from '@/lib/feed/service';
import { objectId } from '@/lib/validation';

export const GET = route({ query: z.object({ after: z.coerce.date().optional() }) }, async ({ actor, params, query }) => ok(await readReplies(actor, objectId.parse(params.id), query.after)));
