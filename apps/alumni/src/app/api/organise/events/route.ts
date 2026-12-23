import { created, ok } from '@campus/core/api/handler';
import { createEvent, eventSchema, listRun, runQuery } from '@campus/core/events/manage';
import { organiserRoute } from '@/lib/organiser';

export const GET = organiserRoute({ query: runQuery }, async ({ organiser, query }) => ok(await listRun(organiser, query)));
export const POST = organiserRoute({ body: eventSchema, rateLimit: 'write' }, async ({ organiser, body }) => created(await createEvent(organiser, body)));
