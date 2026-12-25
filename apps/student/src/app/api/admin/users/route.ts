import { BYLINE, membersOf, membershipAt } from '@campus/core/membership/access';
import { z } from 'zod';
import type { QueryFilter } from 'mongoose';
import { route, ok, paginate, pageMeta } from '@campus/core/api/handler';
import { objectId } from '@/lib/validation';
import { USER_ROLES } from '@campus/core/constants';
import { changeRole, confirmAlumni, setStudies, suspend, restore, revokeSessions, resetTwoFactor } from '@campus/core/admin/people';
import User, { type IUser } from '@campus/core/models/User';
import { studiesSchema } from '@campus/core/portals/schema';

const querySchema = z.object({
  search: z.string().trim().max(80).optional(),
  role: z.enum(USER_ROLES).optional(),
  status: z.enum(['all', 'active', 'suspended', 'unconfirmed']).default('all'),
  page: z.coerce.number().int().min(1).max(500).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(25),
});

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** The campus directory for admins: who is here, in what role, in what state. */
export const GET = route({ query: querySchema, requireAdmin: true }, async ({ actor, query }) => {
  // People who say they graduated from here and nobody has checked yet.
  const unconfirmedAlum = query.status === 'unconfirmed';
  const filter: QueryFilter<IUser> = membersOf(actor.campus, {
    role: query.role,
    active: query.status === 'all' ? undefined : query.status !== 'suspended',
    unconfirmedAlum,
  });
  if (query.search) {
    const pattern = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [{ name: pattern }, { email: pattern }];
  }

  const { skip, limit } = paginate(query);
  const [users, total, roleCounts] = await Promise.all([
    User.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .select(`name email image ${BYLINE} createdAt lastCheckInAt linkedAccounts.provider twoFactor.enabledAt`)
      .lean(),
    User.countDocuments(filter),
    User.aggregate<{ _id: string; count: number }>([
      { $match: membersOf(actor.campus) },
      { $unwind: '$memberships' },
      { $match: { 'memberships.campus': actor.campus } },
      { $group: { _id: '$memberships.role', count: { $sum: 1 } } },
    ]),
  ]);

  return ok({
    users: users.map((user) => {
      const membership = membershipAt(user, actor.campus)!;
      return {
      _id: String(user._id),
      name: user.name,
      email: user.email,
      image: user.image ?? '',
      role: membership.role,
      portal: membership.portal ?? 'general',
      course: membership.course ?? '',
      department: membership.department ?? '',
      years: membership.years ?? 2,
      year: membership.year,
      batch: membership.batch,
      suspended: Boolean(membership.suspendedAt),
      suspensionReason: membership.suspensionReason ?? '',
      joinedAt: membership.joinedAt ?? user.createdAt,
      lastActiveAt: user.lastCheckInAt ?? null,
      sso: (user.linkedAccounts ?? []).map((link) => link.provider),
      twoFactor: Boolean(user.twoFactor?.enabledAt),
      unconfirmedAlum: membership.role === 'alumni' && !membership.alumniConfirmedAt,
      isYou: String(user._id) === actor.id,
      };
    }),
    roleCounts: Object.fromEntries(roleCounts.map((row) => [row._id, row.count])),
    pagination: pageMeta(query, total),
  });
});

const actionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('set_role'), userId: objectId, role: z.enum(USER_ROLES), reason: z.string().trim().max(500).default('') }),
  z.object({ action: z.literal('set_studies'), userId: objectId, studies: studiesSchema }),
  z.object({ action: z.literal('suspend'), userId: objectId, reason: z.string().trim().max(500) }),
  z.object({ action: z.literal('confirm_alumni'), userId: objectId, reason: z.string().trim().max(500).default('') }),
  z.object({ action: z.literal('restore'), userId: objectId, reason: z.string().trim().max(500).default('') }),
  z.object({ action: z.literal('revoke_sessions'), userId: objectId, reason: z.string().trim().max(500).default('') }),
  z.object({ action: z.literal('reset_two_factor'), userId: objectId, reason: z.string().trim().max(500) }),
]);

export const PATCH = route({ body: actionSchema, requireAdmin: true, rateLimit: 'write' }, async ({ actor, body }) => {
  if (body.action === 'set_role') await changeRole(actor, body.userId, body.role, body.reason);
  else if (body.action === 'set_studies') await setStudies(actor, body.userId, body.studies);
  else if (body.action === 'suspend') await suspend(actor, body.userId, body.reason);
  else if (body.action === 'confirm_alumni') await confirmAlumni(actor, body.userId, body.reason);
  else if (body.action === 'restore') await restore(actor, body.userId, body.reason);
  else if (body.action === 'revoke_sessions') await revokeSessions(actor, body.userId, body.reason);
  else await resetTwoFactor(actor, body.userId, body.reason);
  return ok({ done: true });
});
