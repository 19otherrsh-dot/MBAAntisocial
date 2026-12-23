import { route } from '@campus/core/api/handler';
import { officeReport, reportRows } from '@campus/core/reporting/report';
import { csvFile } from '@/lib/csv-file';
import { insightsQuery } from '@/lib/insights';

export const GET = route({ requireAlumniOffice: true, query: insightsQuery }, async ({ actor, query }) =>
  csvFile('alumni-report.csv', reportRows(await officeReport(actor.campus, query.days)))
);
