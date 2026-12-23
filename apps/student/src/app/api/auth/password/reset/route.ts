import { publicRoute, ok } from '@campus/core/api/handler';
import { ApiError } from '@campus/core/api/errors';
import { resetPasswordSchema } from '@/lib/validation';
import { hashToken } from '@campus/core/tokens';
import User from '@campus/core/models/User';
import { recordAudit } from '@campus/core/audit';
import { removeAllSubscriptions } from '@campus/core/push/subscriptions';

/**
 * Completes a password reset from the emailed link.
 *
 * Setting `passwordChangedAt` is what signs out every existing session: the
 * route wrapper refuses any token established before it. Following the link
 * also proves ownership of the address, so it counts as confirming it.
 */
export const POST = publicRoute({ body: resetPasswordSchema, rateLimit: 'login' }, async ({ body }) => {
  const user = await User.findOne({
    'passwordReset.tokenHash': hashToken(body.token),
    'passwordReset.expiresAt': { $gt: new Date() },
  }).select('+passwordReset +emailVerification');

  if (!user) {
    throw ApiError.badRequest('That link has expired or was already used. Ask for a fresh one.');
  }

  user.password = body.password; // Hashed by the pre-save hook.
  user.passwordChangedAt = new Date();
  user.passwordReset = undefined;
  user.emailVerification = undefined;
  user.emailVerifiedAt ??= new Date();
  await user.save();
  await removeAllSubscriptions(String(user._id));

  await recordAudit({
    actor: { id: String(user._id), campus: user.campus, name: user.name, role: user.role },
    action: 'account.password_reset',
    target: { type: 'user', id: String(user._id), label: user.name },
  });

  return ok({ reset: true });
});
