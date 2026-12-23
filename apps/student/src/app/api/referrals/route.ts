import { z } from 'zod';
import { created, ok } from '@campus/core/api/handler';
import { ROLE_TRACKS } from '@campus/core/constants';
import { askForReferral, board } from '@campus/core/referrals/service';
import { objectId } from '@campus/core/routes/schemas';
import { askingRoute } from '@/lib/help';

const query = z.object({ q: z.string().trim().max(80).optional(), track: z.enum(ROLE_TRACKS).optional(), page: z.coerce.number().int().min(1).max(100).default(1) });
export const GET = askingRoute({ query }, async ({ actor, query }) => ok(await board(actor, query)));

const body = z.object({
  opening: objectId,
  cv: z.string().regex(/^[0-9a-f]{24}$/i, 'Pick one of your CVs.'),
  note: z.string().trim().min(40, 'Say why you suit the job. They are putting their name to it.').max(1000),
});
export const POST = askingRoute({ body, rateLimit: 'booking' }, async ({ actor, body }) => created(await askForReferral(actor, body.opening, body)));
