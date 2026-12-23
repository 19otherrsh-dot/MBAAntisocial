import type { ZodType } from 'zod';
import { ApiError } from '@campus/core/api/errors';
import { route, type Actor, type RouteContext } from '@campus/core/api/handler';
import type { RateLimitName } from '@campus/core/api/rate-limit';
import { instituteFor } from '@campus/core/institutes/directory';
import { assertMayAsk } from '@campus/core/mentoring/find';

/** Students, at a college whose alumni app is open: without it there is nobody to ask. */
export async function admitAsker(actor: Actor): Promise<void> {
  assertMayAsk(actor);
  if (!(await instituteFor(actor.campus)).apps.alumni) throw new ApiError(403, 'no_alumni_app', 'Your college has not opened its alumni app yet.');
}

/** The wrapper for everything here that asks alumni for something. */
export function askingRoute<TBody = undefined, TQuery = undefined>(
  options: { body?: ZodType<TBody>; query?: ZodType<TQuery>; rateLimit?: RateLimitName },
  handler: (context: RouteContext<TBody, TQuery>) => Promise<Response>
) {
  return route<TBody, TQuery>(options, async (context) => {
    await admitAsker(context.actor);
    return handler(context);
  });
}
