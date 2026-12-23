import { Types } from 'mongoose';
import User from '@/models/User';
import { notify } from '@/lib/notifications';
import { ApiError } from '@/lib/api/errors';
import { recordAudit } from '@/lib/audit';
import { ADMIN_ROLES, MODERATOR_ROLES, STAFF_ROLES, type UserRole } from '@/lib/constants';
import type { Actor } from '@/lib/api/handler';
import { revokeAllSessions } from '@/lib/security/sessions';
import { clear as clearTwoFactor } from '@/lib/security/two-factor';

/**
 * People management for institute admins. Every rule that protects the campus
 * from a mistaken or malicious admin lives here, beside the audit write, so no
 * route can change a role without both.
 */

function auditActor(actor: Actor) {
  return { id: actor.id, campus: actor.campus, name: actor.name, role: actor.role };
}

async function loadTarget(actor: Actor, userId: string) {
  // Campus-scoped: an admin can only see and act on their own campus.
  const user = await User.findOne({ _id: userId, campus: actor.campus }).select('name role suspendedAt year alumniConfirmedAt');
  if (!user) throw ApiError.notFound('That person is not on your campus.');
  return user;
}

async function assertNotLastAdmin(campus: string, userId: string) {
  const others = await User.countDocuments({
    campus,
    role: { $in: ADMIN_ROLES },
    suspendedAt: { $exists: false },
    _id: { $ne: userId },
  });
  if (others === 0) {
    throw ApiError.conflict('This is the campus’s last admin. Make someone else an admin first.');
  }
}

export async function changeRole(actor: Actor, userId: string, role: UserRole, reason: string): Promise<void> {
  if (userId === actor.id) {
    throw ApiError.badRequest('You cannot change your own role. Ask another admin.');
  }
  const user = await loadTarget(actor, userId);
  if (user.role === role) return;

  if (ADMIN_ROLES.includes(user.role) && !ADMIN_ROLES.includes(role)) {
    await assertNotLastAdmin(actor.campus, userId);
  }

  const before = user.role;
  user.role = role;
  // An admin choosing "alumni" is the confirmation.
  if (role === 'alumni') {
    user.alumniConfirmedAt = new Date();
    user.alumniConfirmedBy = new Types.ObjectId(actor.id);
  }
  await user.save();

  await recordAudit({
    actor: auditActor(actor),
    action: 'role.changed',
    target: { type: 'user', id: userId, label: user.name },
    detail: {
      from: before,
      to: role,
      reason,
      grantsModeration: MODERATOR_ROLES.includes(role),
      grantsReport: STAFF_ROLES.includes(role),
    },
  });
}

export async function suspend(actor: Actor, userId: string, reason: string): Promise<void> {
  if (userId === actor.id) throw ApiError.badRequest('You cannot suspend yourself.');
  if (!reason.trim()) {
    throw ApiError.unprocessable('Some fields need fixing.', { reason: 'Say why. It is kept in the audit log.' });
  }
  const user = await loadTarget(actor, userId);
  if (user.suspendedAt) return;
  if (ADMIN_ROLES.includes(user.role)) await assertNotLastAdmin(actor.campus, userId);

  // Takes effect on the person's next request: the route wrapper reads this flag live.
  await User.updateOne(
    { _id: userId },
    { $set: { suspendedAt: new Date(), suspendedBy: actor.id, suspensionReason: reason.slice(0, 500) } }
  );
  await recordAudit({
    actor: auditActor(actor),
    action: 'user.suspended',
    target: { type: 'user', id: userId, label: user.name },
    detail: { reason },
  });
}

export async function restore(actor: Actor, userId: string, reason: string): Promise<void> {
  const user = await loadTarget(actor, userId);
  if (!user.suspendedAt) return;
  await User.updateOne(
    { _id: userId },
    { $unset: { suspendedAt: 1, suspendedBy: 1 }, $set: { suspensionReason: '' } }
  );
  await recordAudit({
    actor: auditActor(actor),
    action: 'user.restored',
    target: { type: 'user', id: userId, label: user.name },
    detail: { reason },
  });
}

/** Vouches that someone who signed up as an alum really is one, which lets them post referrals. */
export async function confirmAlumni(actor: Actor, userId: string, reason: string): Promise<void> {
  if (userId === actor.id) throw ApiError.badRequest('Ask another admin to confirm you.');
  const user = await loadTarget(actor, userId);
  if (user.role !== 'alumni') throw ApiError.conflict('Only people with the alumni role need confirming.');
  if (user.alumniConfirmedAt) return;

  await User.updateOne({ _id: userId }, { $set: { alumniConfirmedAt: new Date(), alumniConfirmedBy: actor.id } });
  await recordAudit({
    actor: auditActor(actor),
    action: 'alumni.confirmed',
    target: { type: 'user', id: userId, label: user.name },
    detail: { reason },
  });
  await notify({
    user: userId,
    kind: 'moderation_action',
    title: 'Your campus confirmed you as an alum',
    body: 'You can post referrals now.',
    href: '/jobs',
  });
}

/** Ends every session the person has — a lost laptop, a shared password. */
export async function revokeSessions(actor: Actor, userId: string, reason: string): Promise<void> {
  const user = await loadTarget(actor, userId);
  await revokeAllSessions(userId);
  await recordAudit({
    actor: auditActor(actor),
    action: 'sessions.revoked',
    target: { type: 'user', id: userId, label: user.name },
    detail: { by: 'admin', reason },
  });
}

/**
 * Removes someone's two-step verification so they can set it up again — the
 * lost-phone case. Also signs them out, so whoever holds their old session has
 * to get past sign-in again. Not on yourself: use your recovery codes.
 */
export async function resetTwoFactor(actor: Actor, userId: string, reason: string): Promise<void> {
  if (userId === actor.id) throw ApiError.badRequest('Use a recovery code to reset your own two-step verification.');
  if (!reason) throw ApiError.badRequest('Give a reason. It goes in the audit log.');
  const user = await loadTarget(actor, userId);
  await clearTwoFactor(userId);
  await revokeAllSessions(userId);
  await recordAudit({
    actor: auditActor(actor),
    action: 'security.two_factor_reset',
    target: { type: 'user', id: userId, label: user.name },
    detail: { reason },
  });
}
