import { z } from 'zod';
import { route } from '@/lib/api/handler';
import { SCREENS } from '@/lib/analytics/events';
import { track } from '@/lib/analytics/track';

const bodySchema = z.object({ screen: z.enum(SCREENS) });

/** The browser reports which screen was opened; the server decides what, if anything, to do with it. */
export const POST = route({ body: bodySchema, rateLimit: 'analytics' }, async ({ actor, body }) => {
  await track(actor.id, { name: 'screen_viewed', props: { screen: body.screen } });
  return new Response(null, { status: 204 });
});
