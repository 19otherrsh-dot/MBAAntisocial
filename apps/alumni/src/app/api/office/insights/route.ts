import { ok, route } from '@campus/core/api/handler';
import { officeReport } from '@campus/core/reporting/report';
import { insightsQuery } from '@/lib/insights';

export const GET = route({ requireAlumniOffice: true, query: insightsQuery }, async ({ actor, query }) => ok(await officeReport(actor.campus, query.days)));
