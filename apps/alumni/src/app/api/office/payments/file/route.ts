import { route } from '@campus/core/api/handler';
import { accountRows, periodSchema } from '@campus/core/payments/office';
import { csvFile } from '@/lib/csv-file';

export const GET = route({ requireAlumniOffice: true, query: periodSchema }, async ({ actor, query }) => csvFile('invoices.csv', await accountRows(actor.campus, query)));
