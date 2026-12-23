import { ok } from '@campus/core/api/handler';
import { book, bookSchema } from '@campus/core/events/booking';
import { readEvent } from '@campus/core/events/read';
import { memberRoute } from '@/lib/member';

export const GET = memberRoute({}, async ({ member, params }) => ok(await readEvent(member, params.id)));
export const POST = memberRoute({ body: bookSchema, rateLimit: 'booking' }, async ({ member, params, body }) => ok(await book(member, params.id, body)));
