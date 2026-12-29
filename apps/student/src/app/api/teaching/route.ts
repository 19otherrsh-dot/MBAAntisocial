import { created, ok, route } from '@campus/core/api/handler';
import { createUnit, writtenAt } from '@campus/core/lessons/college';
import { unitSchema } from '@campus/core/lessons/write';

/** What this college has written, out or not. */
export const GET = route({ requireStaff: true }, async ({ actor }) => ok({ units: await writtenAt(actor.campus) }));
export const POST = route({ requireStaff: true, body: unitSchema, rateLimit: 'write' }, async ({ actor, body }) => created(await createUnit(actor, body)));
