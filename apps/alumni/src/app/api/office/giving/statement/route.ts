import { ok, route } from '@campus/core/api/handler';
import { statementSummary, yearQuery } from '@campus/core/giving/statement';

export const GET = route({ requireAlumniOffice: true, query: yearQuery }, async ({ actor, query }) => ok(await statementSummary(actor.campus, query.year)));
