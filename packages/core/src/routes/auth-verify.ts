import { publicRoute, ok } from '../api/handler';
import { ApiError } from '../api/errors';
import { verifyEmailSchema } from './schemas';
import { hashToken } from '../tokens';
import User from '../models/User';
import { confirmFromList } from '../alumni/members';
import { membershipsOf } from '../membership/access';

/** Confirms an address from the emailed link. Single use. */
export const POST = publicRoute({ body: verifyEmailSchema, rateLimit: 'login' }, async ({ body }) => {
  const user = await User.findOneAndUpdate(
    {
      'emailVerification.tokenHash': hashToken(body.token),
      'emailVerification.expiresAt': { $gt: new Date() },
    },
    { $set: { emailVerifiedAt: new Date() }, $unset: { emailVerification: 1 } },
    { new: true }
  )
    .select('email campus batch portal course department years year senior role memberships createdAt')
    .lean();

  if (!user) {
    throw ApiError.badRequest('That link has expired or was already used. Ask for a fresh one.');
  }

  // The address now proves who they are, so a college's list can vouch for someone who said they graduated there.
  for (const { campus, role } of membershipsOf(user)) {
    if (role === 'alumni') await confirmFromList(String(user._id), campus).catch((error: unknown) => console.error('[alumni] could not check the list:', error));
  }

  return ok({ verified: true, email: user.email });
});
