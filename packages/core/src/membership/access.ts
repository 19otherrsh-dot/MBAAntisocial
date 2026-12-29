import type { Types } from 'mongoose';
import type { UserRole } from '../constants';
import type { IUser, Membership } from '../models/User';
import type { PortalId } from '../portals';

/**
 * Reading memberships. Pure.
 *
 * A person can belong to several colleges, with a role of their own at each.
 * `User.campus` names their home college, and the role, batch and suspension
 * beside it are a copy of that membership; everything that decides access
 * reads the memberships.
 */
type HomeFields = Pick<IUser, 'campus' | 'batch' | 'year' | 'role'> &
  Partial<Pick<IUser, 'portal' | 'course' | 'department' | 'years' | 'senior' | 'alumniConfirmedAt' | 'alumniConfirmedBy' | 'suspendedAt' | 'suspendedBy' | 'suspensionReason' | 'createdAt'>>;
export type WithMemberships = HomeFields & { memberships?: Membership[] };

/** The membership described by an account's own fields. */
export function homeMembershipOf(user: HomeFields): Omit<Membership, '_id'> {
  return {
    campus: user.campus,
    role: user.role,
    batch: user.batch,
    portal: user.portal ?? 'general',
    course: user.course ?? '',
    department: user.department ?? '',
    years: user.years ?? 2,
    year: user.year,
    senior: user.senior ?? false,
    joinedAt: user.createdAt ?? new Date(),
    suspensionReason: user.suspensionReason ?? '',
    ...(user.alumniConfirmedAt ? { alumniConfirmedAt: user.alumniConfirmedAt, alumniConfirmedBy: user.alumniConfirmedBy } : {}),
    ...(user.suspendedAt ? { suspendedAt: user.suspendedAt, suspendedBy: user.suspendedBy } : {}),
  };
}

/** Every membership. An account from before memberships existed has the one its fields describe. */
export function membershipsOf(user: WithMemberships): Array<Omit<Membership, '_id'> & { _id?: Types.ObjectId }> {
  return user.memberships?.length ? user.memberships : [homeMembershipOf(user)];
}

export function membershipAt(user: WithMemberships, campus: string) {
  return membershipsOf(user).find((membership) => membership.campus === campus) ?? null;
}

/**
 * The membership a request acts as: the college the person switched to, else
 * their home college, else any they can still use. Null when every one is
 * suspended. `wanted` comes from a cookie, so it only ever selects among the
 * person's own memberships.
 */
export function activeMembership(
  user: WithMemberships,
  wanted?: string,
  /** Rules out colleges that are closed, or not in this app. */
  open: (membership: Omit<Membership, '_id'>) => boolean = () => true
) {
  const usable = membershipsOf(user).filter((membership) => !membership.suspendedAt && open(membership));
  return (
    (wanted ? usable.find((membership) => String(membership._id) === wanted) : undefined) ??
    usable.find((membership) => membership.campus === user.campus) ??
    usable[0] ??
    null
  );
}

export const isLockedOut = (user: WithMemberships): boolean => activeMembership(user) === null;

/** Colleges both people belong to and are in good standing at. */
export function sharedCampuses(a: WithMemberships, b: WithMemberships): string[] {
  const usable = (user: WithMemberships) => membershipsOf(user).filter((m) => !m.suspendedAt).map((m) => m.campus);
  const theirs = new Set(usable(b));
  return usable(a).filter((campus) => theirs.has(campus));
}

export interface MemberCriteria {
  role?: UserRole | { $in: readonly UserRole[] } | { $nin: readonly UserRole[] };
  /** Far enough along to help others, or not yet. */
  senior?: boolean;
  portal?: PortalId;
  /** True for people in good standing, false for suspended ones. */
  active?: boolean;
  unconfirmedAlum?: boolean;
}

/** The query for a college's members. One place, so no list can forget part of it. */
export function membersOf(campus: string, criteria: MemberCriteria = {}) {
  return {
    memberships: {
      $elemMatch: {
        campus,
        ...(criteria.role ? { role: criteria.role } : {}),
        ...(criteria.senior === undefined ? {} : { senior: criteria.senior }),
        ...(criteria.portal ? { portal: criteria.portal } : {}),
        // Asked for by date, the suspended few come straight from the index. "It exists" would read every member to see.
        ...(criteria.active === undefined ? {} : { suspendedAt: criteria.active ? { $exists: false } : { $gt: new Date(0) } }),
        ...(criteria.unconfirmedAlum ? { role: 'alumni', alumniConfirmedAt: { $exists: false } } : {}),
      },
    },
  };
}

/** The query for people in good standing somewhere, for lists that span colleges. `from` narrows it to some of them: see `openTo`. */
export const activeAnywhere = (from: { campus?: string | { $nin: string[] } } = {}) => ({ memberships: { $elemMatch: { ...from, suspendedAt: { $exists: false } } } });

/** Add to a `select()` or `populate()` whose result goes through `seenFrom`. */
export const BYLINE = 'campus batch portal course department years year senior role memberships';
const OF_A_COLLEGE = ['campus', 'batch', 'portal', 'course', 'department', 'years', 'year', 'senior', 'role'] as const;

const isPlain = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && Object.getPrototypeOf(value) === Object.prototype;

/**
 * Shows people as members of one college.
 *
 * Someone at two colleges has a batch, year and role at each. This walks a
 * lean query result and gives every person in it the byline of the college
 * being looked at, then drops the membership list: who else they belong to is
 * nobody's business. `campus: null` keeps their home byline.
 */
export function seenFrom<T>(campus: string | null, value: T): T {
  if (Array.isArray(value)) return value.map((item) => seenFrom(campus, item)) as T;
  if (!isPlain(value)) return value;
  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    if (key !== 'memberships') out[key] = seenFrom(campus, item);
  }
  if (campus && Array.isArray(value.memberships)) {
    const own = (value.memberships as Membership[]).find((membership) => membership.campus === campus);
    if (own) {
      for (const field of OF_A_COLLEGE) if (field in out) out[field] = own[field];
    }
  }
  return out as T;
}
