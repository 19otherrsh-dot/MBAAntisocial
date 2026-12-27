import { Types } from 'mongoose';
import User, { type Membership } from '../models/User';
import { ApiError } from '../api/errors';
import { homeMembershipOf } from './access';
import { refreshPlace } from '../league/week';

/**
 * Writing memberships. Everything that changes one goes through here, because
 * the home membership is also copied onto the account itself: that copy keeps
 * the previous release working against the same database, so a deploy can be
 * undone.
 */
export type MembershipChange = Partial<
  Pick<Membership, 'role' | 'batch' | 'portal' | 'course' | 'department' | 'years' | 'year' | 'senior' | 'alumniConfirmedAt' | 'alumniConfirmedBy' | 'suspendedAt' | 'suspendedBy' | 'suspensionReason'>
>;

/** Fields given as `undefined` are cleared. */
export async function changeMembership(userId: string, campus: string, change: MembershipChange): Promise<void> {
  const user = await User.findById(userId).select('campus').lean();
  if (!user) throw ApiError.notFound('That person is not on your campus.');
  const $set: Record<string, unknown> = {};
  const $unset: Record<string, 1> = {};
  const prefixes = user.campus === campus ? ['memberships.$.', ''] : ['memberships.$.'];
  for (const prefix of prefixes) {
    for (const [field, value] of Object.entries(change)) {
      if (value === undefined) $unset[prefix + field] = 1;
      else $set[prefix + field] = value;
    }
  }
  const result = await User.updateOne(
    { _id: userId, 'memberships.campus': campus },
    { ...(Object.keys($set).length ? { $set } : {}), ...(Object.keys($unset).length ? { $unset } : {}) },
    { runValidators: true }
  );
  if (result.matchedCount === 0) throw ApiError.notFound('That person is not on your campus.');
  if ('suspendedAt' in change) await refreshPlace(userId);
}

/** Adds a college to an existing account. False when they already belong to it. */
export async function joinCollege(
  userId: string,
  membership: Pick<Membership, 'campus' | 'role' | 'batch' | 'year'> & Partial<Pick<Membership, 'portal' | 'course' | 'department' | 'years' | 'senior' | 'alumniConfirmedAt' | 'alumniConfirmedBy'>>
): Promise<boolean> {
  await adoptMemberships(userId);
  const result = await User.updateOne(
    { _id: userId, 'memberships.campus': { $ne: membership.campus } },
    { $push: { memberships: { _id: new Types.ObjectId(), ...membership, joinedAt: new Date(), suspensionReason: '' } } },
    { runValidators: true }
  );
  if (result.modifiedCount === 1) await refreshPlace(userId);
  return result.modifiedCount === 1;
}

/**
 * Writes down the membership an older account only implies. Needed for people
 * who signed up on the previous release while this one was being rolled out.
 */
export async function adoptMemberships(userId: string): Promise<void> {
  const user = await User.findOne({ _id: userId, 'memberships.0': { $exists: false } }).lean();
  if (!user) return;
  await User.updateOne(
    { _id: userId, 'memberships.0': { $exists: false } },
    { $set: { memberships: [{ _id: new Types.ObjectId(), ...homeMembershipOf(user) }] } }
  );
}
