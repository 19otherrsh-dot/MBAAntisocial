import { guestRows } from '@campus/core/events/manage';
import { csvFile } from '@/lib/csv-file';
import { organiserRoute } from '@/lib/organiser';

export const GET = organiserRoute({}, async ({ organiser, params }) => csvFile('guests.csv', await guestRows(organiser, params.id)));
