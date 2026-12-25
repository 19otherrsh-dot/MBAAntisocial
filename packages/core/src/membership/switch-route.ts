import { z } from 'zod';
import { ACTIVE_COLLEGE_COOKIE, ok, route } from '../api/handler';
import { ApiError } from '../api/errors';
import User from '../models/User';
import { membershipsOf } from './access';

const body = z.object({ membershipId: z.string().regex(/^[0-9a-f]{24}$/i) });

/**
 * Switches which of their colleges a person is looking at. Every app mounts
 * this. The cookie only remembers the choice: each request checks it against
 * the person's memberships, so editing it gets them nowhere new.
 */
export const switchCollege = route({ body, rateLimit: 'write' }, async ({ actor, body: { membershipId }, request }) => {
  const user = await User.findById(actor.id).select('campus batch portal course department years year senior role memberships').lean();
  const chosen = user && membershipsOf(user).find((membership) => String(membership._id) === membershipId);
  if (!chosen || chosen.suspendedAt) throw ApiError.notFound('You are not a member of that college.');

  const response = ok({ switched: true });
  response.cookies.set(ACTIVE_COLLEGE_COOKIE, membershipId, {
    httpOnly: true,
    sameSite: 'lax',
    secure: request.nextUrl.protocol === 'https:',
    path: '/',
    maxAge: 180 * 24 * 60 * 60,
  });
  return response;
});
