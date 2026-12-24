import { ok, route } from '@campus/core/api/handler';
import { listPledges, pledgesQuery } from '@campus/core/giving/office';

export const GET = route({ requireAlumniOffice: true, query: pledgesQuery }, async ({ actor, query }) => ok(await listPledges(actor.campus, query)));
