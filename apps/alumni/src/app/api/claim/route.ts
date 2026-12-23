import { z } from 'zod';
import { ok, publicRoute } from '@campus/core/api/handler';
import { previewClaim } from '@/lib/joining/claims';

export const POST = publicRoute({ body: z.object({ token: z.string().max(2000) }), rateLimit: 'join' }, async ({ body }) => ok(await previewClaim(body.token)));
