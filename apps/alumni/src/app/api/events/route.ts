import { ok } from '@campus/core/api/handler';
import { eventsQuery, listEvents } from '@campus/core/events/read';
import { memberRoute } from '@/lib/member';

export const GET = memberRoute({ query: eventsQuery }, async ({ member, query }) => ok(await listEvents(member, query)));
