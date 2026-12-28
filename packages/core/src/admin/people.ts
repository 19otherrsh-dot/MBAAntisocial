import { Types } from 'mongoose';
import User from '../models/User';
import { membersOf, membershipAt, membershipsOf } from '../membership/access';
import { changeMembership } from '../membership/service';
import { notify } from '../notifications';
import { ApiError } from '../api/errors';
import { recordAudit } from '../audit';
import { ADMIN_ROLES, MODERATOR_ROLES, PRIVILEGED_ROLES, STAFF_ROLES, type UserRole } from '../constants';
import type { Actor } from '../api/handler';
import { revokeAllSessions } from '../security/sessions';
import { clear as clearTwoFactor } from '../security/two-factor';
import { instituteFor } from '../institutes/directory';
import { assertOffered } from '../portals/offered';
import { place, studiesLine, type Studies } from '../portals/studies';

/**
 * People management for institute admins. Every rule that protects the campus
 * from a mistaken or malicious admin lives here, beside the audit write, so no
 * route can change a role without both.
 */

function auditActor(actor: Actor) {
  return { id: actor.id, campus: actor.campus, name: actor.name, role: actor.role };
}

async function loadTarget(actor: Actor, userId: string) {
  // Campus-scoped: an admin can only see and act on their own campus, and on
  // the person's standing there. Their other colleges are not this admin's.
  const user = await User.findOne({ _id: userId, ...membersOf(actor.campus) }).select('name campus memberships').lean();
  const membership = user && membershipAt(user, actor.campus);
  if (!user || !membership) throw ApiError.notFound('That person is not on your campus.');
  const privilegedElsewhere = membershipsOf(user).some(
    (other) => other.campus !== actor.campus && PRIVILEGED_ROLES.includes(other.role)
  );
  return { ...membership, name: user.name, privilegedElsewhere };
}

async function assertNotLastAdmin(campus: string, userId: string) {
  const others = await User.countDocuments({
    ...membersOf(campus, { role: { $in: ADMIN_ROLES }, active: true }),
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
  await changeMembership(userId, actor.campus, {
    role,
    // An admin choosing "alumni" is the confirmation.
    ...(role === 'alumni' ? { alumniConfirmedAt: new Date(), alumniConfirmedBy: new Types.ObjectId(actor.id) } : {}),
  });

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

/** Corrects what someone studies. Being far enough along comes with it, and so does being allowed to host. */
export async function setStudies(actor: Actor, userId: string, studies: Studies): Promise<void> {
  const user = await loadTarget(actor, userId);
  if (!STUDYING.includes(user.role)) throw ApiError.badRequest('Only students are in a year. Change their role first.');
  assertOffered(await instituteFor(actor.campus), studies.portal, user.portal);
  const placed = place(studies);
  await changeMembership(userId, actor.campus, { ...placed, role: placed.senior ? 'mentor' : 'student' });
  await recordAudit({
    actor: auditActor(actor),
    action: 'studies.changed',
    target: { type: 'user', id: userId, label: user.name },
    detail: { from: studiesLine(user), to: studiesLine(placed) },
  });
}
const STUDYING: readonly UserRole[] = ['student', 'mentor'];

export async function suspend(actor: Actor, userId: string, reason: string): Promise<void> {
  if (userId === actor.id) throw ApiError.badRequest('You cannot suspend yourself.');
  if (!reason.trim()) {
    throw ApiError.unprocessable('Some fields need fixing.', { reason: 'Say why. It is kept in the audit log.' });
  }
  const user = await loadTarget(actor, userId);
  if (user.suspendedAt) return;
  if (ADMIN_ROLES.includes(user.role)) await assertNotLastAdmin(actor.campus, userId);

  // Takes effect on the person's next request: the route wrapper reads this flag live.
  await changeMembership(userId, actor.campus, {
    suspendedAt: new Date(),
    suspendedBy: new Types.ObjectId(actor.id),
    suspensionReason: reason.slice(0, 500),
  });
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
  await changeMembership(userId, actor.campus, { suspendedAt: undefined, suspendedBy: undefined, suspensionReason: '' });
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

  await changeMembership(userId, actor.campus, { alumniConfirmedAt: new Date(), alumniConfirmedBy: new Types.ObjectId(actor.id) });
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
  // Two-step belongs to the account, so this would weaken another college too.
  if (user.privilegedElsewhere) {
    throw ApiError.forbidden('This person is staff at another college too. Ask the platform team to reset their two-step verification.');
  }
  await clearTwoFactor(userId);
  await revokeAllSessions(userId);
  await recordAudit({
    actor: auditActor(actor),
    action: 'security.two_factor_reset',
    target: { type: 'user', id: userId, label: user.name },
    detail: { reason },
  });
}
