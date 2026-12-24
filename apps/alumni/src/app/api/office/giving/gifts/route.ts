import { created, ok, route } from '@campus/core/api/handler';
import { giftsQuery, listGifts, recordGift, recordSchema } from '@campus/core/giving/office';

export const GET = route({ requireAlumniOffice: true, query: giftsQuery }, async ({ actor, query }) => ok(await listGifts(actor.campus, query)));
/** One that came by cheque, transfer or cash. */
export const POST = route({ requireAlumniOffice: true, body: recordSchema, rateLimit: 'write' }, async ({ actor, body }) => created(await recordGift(actor, body)));
