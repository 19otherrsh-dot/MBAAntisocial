import { MODERATOR_ROLES, type UserRole } from '@/lib/constants';

/**
 * Who may post an alumni referral. A referral carries the weight of a real
 * graduate at a real employer, so "I ticked alumni at sign-up" is not enough:
 * staff confirm the person first. Moderators and admins already are staff.
 *
 * One rule, asked by the API and by the page, so they cannot disagree.
 */
export function canPostReferrals(person: { role: UserRole; alumniConfirmedAt?: Date | null }): boolean {
  if (MODERATOR_ROLES.includes(person.role)) return true;
  return person.role === 'alumni' && Boolean(person.alumniConfirmedAt);
}
