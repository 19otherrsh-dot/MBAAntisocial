import { created, ok, route } from '@campus/core/api/handler';
import { addRecord, recordSchema, recordsQuery, searchRecords } from '@/lib/records/service';

export const GET = route({ requireAlumniOffice: true, query: recordsQuery }, async ({ actor, query }) => ok(await searchRecords(actor.campus, query)));
export const POST = route({ requireAlumniOffice: true, body: recordSchema, rateLimit: 'write' }, async ({ actor, body }) => created(await addRecord(actor, body)));
