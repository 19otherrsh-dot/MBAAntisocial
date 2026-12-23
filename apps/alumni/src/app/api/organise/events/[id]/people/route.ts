import { z } from 'zod';
import { ok } from '@campus/core/api/handler';
import { guestsQuery, listGuests, removeBooking } from '@campus/core/events/manage';
import { objectId } from '@campus/core/routes/schemas';
import { organiserRoute } from '@/lib/organiser';

export const GET = organiserRoute({ query: guestsQuery }, async ({ organiser, params, query }) => ok(await listGuests(organiser, params.id, query)));
export const DELETE = organiserRoute({ query: z.object({ id: objectId }), rateLimit: 'write' }, async ({ organiser, params, query }) => {
  await removeBooking(organiser, params.id, query.id);
  return ok({ done: true });
});
