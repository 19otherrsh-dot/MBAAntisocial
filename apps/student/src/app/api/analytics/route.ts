import { z } from 'zod';
import { route } from '@campus/core/api/handler';
import { SCREENS } from '@campus/core/analytics/events';
import { track } from '@campus/core/analytics/track';

const bodySchema = z.object({ screen: z.enum(SCREENS) });

/** The browser reports which screen was opened; the server decides what, if anything, to do with it. */
export const POST = route({ body: bodySchema, rateLimit: 'analytics' }, async ({ actor, body }) => {
  await track(actor.id, { name: 'screen_viewed', props: { screen: body.screen } });
  return new Response(null, { status: 204 });
});
