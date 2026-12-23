import type { ZodType } from 'zod';
import { profileOf } from '@campus/core/alumni/members';
import { noteVisit } from '@campus/core/reporting/visits-store';
import type { Viewer } from '@campus/core/alumni/visibility';
import { ApiError } from '@campus/core/api/errors';
import { route, type Actor, type RouteContext } from '@campus/core/api/handler';
import type { RateLimitName } from '@campus/core/api/rate-limit';
import type { IAlumniProfile } from '@campus/core/models/AlumniProfile';

/** A confirmed alum, or staff. What everything behind the front door is given. */
export interface Member {
  actor: Actor;
  /** Null for staff who did not graduate from here. */
  profile: IAlumniProfile | null;
  viewer: Viewer & { campus: string };
}

export async function memberOf(actor: Actor): Promise<Member> {
  if (!actor.isVerified) throw new ApiError(403, 'not_confirmed', 'Your college has not confirmed you yet.');
  const profile = await profileOf(actor.id, actor.campus);
  if (profile) await noteVisit(profile);
  return { actor, profile, viewer: { userId: actor.id, campus: actor.campus, gradYear: profile?.gradYear ?? null } };
}

/**
 * The alumni app's own route wrapper. Someone who only says they graduated
 * gets nowhere unless a route is written with plain `route` on purpose, which
 * is just the ones that help them get confirmed.
 */
export function memberRoute<TBody = undefined, TQuery = undefined>(
  options: { body?: ZodType<TBody>; query?: ZodType<TQuery>; rateLimit?: RateLimitName },
  handler: (context: RouteContext<TBody, TQuery> & { member: Member }) => Promise<Response>
) {
  return route<TBody, TQuery>(options, async (context) => handler({ ...context, member: await memberOf(context.actor) }));
}
