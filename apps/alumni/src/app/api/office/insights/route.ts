import { ok, route } from '@campus/core/api/handler';
import { A_MINUTE, remember } from '@campus/core/cache';
import { officeReport } from '@campus/core/reporting/report';
import { insightsQuery } from '@/lib/insights';

export const GET = route({ requireAlumniOffice: true, query: insightsQuery }, async ({ actor, query }) => ok(await remember(`report:${actor.campus}:${query.days}`, A_MINUTE, () => officeReport(actor.campus, query.days))));
