import { publicRoute, ok } from '@campus/core/api/handler';
import { ApiError } from '@campus/core/api/errors';
import { verifyEmailSchema } from '@/lib/validation';
import { hashToken } from '@campus/core/tokens';
import User from '@campus/core/models/User';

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
    .select('email')
    .lean();

  if (!user) {
    throw ApiError.badRequest('That link has expired or was already used. Ask for a fresh one.');
  }

  return ok({ verified: true, email: user.email });
});
