import { ok, route } from '@campus/core/api/handler';
import { startFor } from '@/lib/start/steps';

/** What to do first, for someone new. Empty once it is done. */
export const GET = route({}, async ({ actor }) => ok({ steps: await startFor(actor) }));
