import { z } from 'zod';
import { ok, publicRoute } from '@campus/core/api/handler';
import { confirmRequest } from '@/lib/joining/requests';

export const POST = publicRoute({ body: z.object({ token: z.string().max(2000) }), rateLimit: 'join' }, async ({ body }) => ok(await confirmRequest(body.token)));
