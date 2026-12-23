import { z } from 'zod';
import { route, ok } from '@campus/core/api/handler';
import { objectId } from '@/lib/validation';
import { seasonOverview } from '@/lib/season/overview';
import { removeSeason, saveSeason, seasonInputSchema } from '@/lib/season/manage';

export const GET = route({}, async ({ actor }) => ok(await seasonOverview(actor)));

const saveSchema = z.object({ seasonId: objectId.optional(), season: seasonInputSchema });

export const POST = route({ body: saveSchema, requireStaff: true, rateLimit: 'write' }, async ({ actor, body }) => {
  const season = await saveSeason(actor, body.season, body.seasonId);
  return ok({ season: { _id: String(season._id) } });
});

export const DELETE = route(
  { body: z.object({ seasonId: objectId }), requireStaff: true, rateLimit: 'write' },
  async ({ actor, body }) => {
    await removeSeason(actor, body.seasonId);
    return ok({ removed: true });
  }
);
