import { z } from 'zod';
import { created, ok } from '@campus/core/api/handler';
import { availableTimes, bookChat } from '@campus/core/mentoring/booking';
import { PROGRAMME_MONTHS } from '@campus/core/mentoring/formats';
import { requestProgramme } from '@campus/core/mentoring/programmes';
import { objectId } from '@campus/core/routes/schemas';
import { askingRoute } from '@/lib/help';

/** When they could be booked for a chat. Limited, because each look asks their real calendar. */
export const GET = askingRoute({ rateLimit: 'directory' }, async ({ actor, params }) => ok({ times: await availableTimes(actor, objectId.parse(params.id), 'career_chat') }));

const body = z.discriminatedUnion('ask', [
  z.object({ ask: z.literal('chat'), startAt: z.coerce.date(), note: z.string().trim().min(10, 'Say what you want to talk about, so they can prepare.').max(500) }),
  z.object({
    ask: z.literal('programme'),
    message: z.string().trim().min(40, 'Say why them, and what you hope to get out of it.').max(1000),
    goals: z.array(z.string().trim().min(3, 'Write a goal.').max(200)).min(1, 'Give at least one goal.').max(3),
    months: z.number().int().refine((value) => (PROGRAMME_MONTHS as readonly number[]).includes(value), 'Pick a length.'),
  }),
]);
export const POST = askingRoute({ body, rateLimit: 'booking' }, async ({ actor, body, params }) => {
  const mentorId = objectId.parse(params.id);
  return body.ask === 'chat'
    ? created({ slot: await bookChat(actor, { mentorId, startAt: body.startAt, note: body.note }) })
    : created(await requestProgramme(actor, { ...body, mentorId }));
});
