import type { ZodType } from 'zod';
import { ApiError } from '@campus/core/api/errors';
import { assertStepUp, route, type Actor, type RouteContext } from '@campus/core/api/handler';
import type { RateLimitName } from '@campus/core/api/rate-limit';
import type { Organiser } from '@campus/core/events/people';
import Chapter from '@campus/core/models/Chapter';
import { memberOf } from './member';

/** The chapters someone leads now. */
export const ledBy = async (actor: Pick<Actor, 'id' | 'campus'>): Promise<string[]> =>
  (await Chapter.find({ campus: actor.campus, leads: actor.id, archivedAt: { $exists: false } }).select('_id').lean()).map(({ _id }) => String(_id));

/** What someone may organise: everything for the alumni office, their own chapters for a lead, and otherwise nothing. */
export async function organiserOf(actor: Actor): Promise<Organiser> {
  if (actor.isAlumniOffice) {
    await assertStepUp(actor);
    return { actor, chapters: null };
  }
  await memberOf(actor);
  const chapters = await ledBy(actor);
  if (chapters.length === 0) throw ApiError.forbidden('This is for chapter leads and the alumni office.');
  return { actor, chapters };
}

/** For screens the alumni office and chapter leads share. What each can reach is decided here, once. */
export function organiserRoute<TBody = undefined, TQuery = undefined>(
  options: { body?: ZodType<TBody>; query?: ZodType<TQuery>; rateLimit?: RateLimitName },
  handler: (context: RouteContext<TBody, TQuery> & { organiser: Organiser }) => Promise<Response>
) {
  return route<TBody, TQuery>(options, async (context) => handler({ ...context, organiser: await organiserOf(context.actor) }));
}
