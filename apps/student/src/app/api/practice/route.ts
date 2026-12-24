import { created, ok, route } from '@campus/core/api/handler';
import { createGroup, groupSchema, listGroups } from '@campus/core/practice/service';

export const GET = route({}, async ({ actor }) => ok(await listGroups(actor)));
export const POST = route({ body: groupSchema, rateLimit: 'booking' }, async ({ actor, body }) => created(await createGroup(actor, body)));
