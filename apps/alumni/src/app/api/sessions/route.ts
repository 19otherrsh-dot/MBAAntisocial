import { ok, paginationSchema } from '@campus/core/api/handler';
import { listSessions } from '@campus/core/sessions/list';
import { memberRoute } from '@/lib/member';

/** Sessions students have booked with this alum. */
export const GET = memberRoute({ query: paginationSchema }, async ({ actor, query }) => ok(await listSessions(actor, { ...query, view: 'hosting' })));
