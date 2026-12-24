import { z } from 'zod';
import { route } from '@campus/core/api/handler';
import { taxYearLabel } from '@campus/core/giving/law';
import { giftRows, statementFile, yearQuery } from '@campus/core/giving/statement';
import { csvFile } from '@/lib/csv-file';

/** `form` has donors’ tax numbers in full. `gifts` has only the ends of them. */
export const GET = route({ requireAlumniOffice: true, query: yearQuery.extend({ what: z.enum(['form', 'gifts']) }), rateLimit: 'figures' }, async ({ actor, query: { year, what } }) =>
  what === 'form' ? csvFile(`form-113-${taxYearLabel(year)}.csv`, await statementFile(actor, year)) : csvFile(`gifts-${taxYearLabel(year)}.csv`, await giftRows(actor.campus, year)));
