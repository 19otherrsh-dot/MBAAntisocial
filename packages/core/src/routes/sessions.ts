import { z } from 'zod';
import { ok, route, type Actor } from '../api/handler';
import { MAX_SLOT_LEAD_DAYS, RATING_MAX, RATING_MIN } from '../constants';
import type { SessionService } from '../sessions/service';
import { httpsLink, objectId } from './schemas';

const ahead = (date: Date) => date.getTime() > Date.now() && date.getTime() <= Date.now() + MAX_SLOT_LEAD_DAYS * 86_400_000;

/** What can be done to a session once it exists. */
const actionSchema = z
  .discriminatedUnion('action', [
    z.object({ action: z.literal('book'), bookingNote: z.string().trim().max(500).default('') }),
    z.object({ action: z.literal('cancel'), reason: z.string().trim().max(500).default('') }),
    z.object({ action: z.literal('reschedule'), startAt: z.coerce.date().refine(ahead, 'Pick a time in the future.'), endAt: z.coerce.date() }),
    z.object({ action: z.literal('link'), meetingLink: httpsLink }),
    z.object({ action: z.literal('complete'), noShow: z.boolean().default(false) }),
  ])
  .refine((body) => body.action !== 'reschedule' || (body.endAt > body.startAt && body.endAt.getTime() - body.startAt.getTime() <= 4 * 3_600_000), {
    message: 'It must end after it starts, within four hours.', path: ['endAt'],
  });

const reviewSchema = z.object({
  scores: z.record(z.string(), z.coerce.number().int().min(RATING_MIN).max(RATING_MAX)),
  comments: z.string().trim().min(10, 'Feedback needs at least 10 characters.').max(2000),
});

/**
 * The endpoints for one session, for either app. Every action re-reads the
 * session and checks what the caller is to it: having its id is never enough.
 */
export function sessionRoutes(service: SessionService, admit: (actor: Actor) => void | Promise<void> = () => {}) {
  return {
    PATCH: route({ body: actionSchema, rateLimit: 'booking' }, async ({ actor, body, params }) => {
      await admit(actor);
      const id = objectId.parse(params.id);
      switch (body.action) {
        case 'book': return ok(await service.book(actor, id, body.bookingNote));
        case 'cancel': return ok(await service.cancel(actor.id, id, body.reason));
        case 'reschedule': return ok(await service.reschedule(actor.id, id, body.startAt, body.endAt));
        case 'link': return ok(await service.setLink(actor.id, id, body.meetingLink));
        case 'complete': return ok(await service.complete(actor.id, id, body.noShow));
      }
    }),
    DELETE: route({ rateLimit: 'write' }, async ({ actor, params }) => ok(await service.withdraw(actor.id, objectId.parse(params.id)))),
    review: route({ body: reviewSchema, rateLimit: 'write' }, async ({ actor, body, params }) => {
      await admit(actor);
      return ok(await service.review(actor.id, objectId.parse(params.id), body));
    }),
  };
}
