import AlumniProfile, { type IAlumniProfile } from '../models/AlumniProfile';
import User from '../models/User';
import { membershipAt } from '../membership/access';
import { gradYearOf } from './batch';
import { acceptAlum } from './accept';
import { findOnList } from './matching';

/**
 * People who were members before the alumni app knew about them: they ticked
 * "alumni" when signing up as a student, or an admin invited them.
 */
async function describe(userId: string, campus: string) {
  const user = await User.findById(userId).select('name email emailVerifiedAt campus batch portal course department years year senior role memberships createdAt alumniConfirmedAt').lean();
  const membership = user && membershipAt(user, campus);
  if (!user || membership?.role !== 'alumni') return null;
  return {
    membership,
    emailIsTheirs: Boolean(user.emailVerifiedAt),
    person: {
      name: user.name, email: user.email, rollNumber: '', programme: '',
      gradYear: gradYearOf(membership.batch) ?? (membership.joinedAt ?? user.createdAt).getUTCFullYear(),
    },
  };
}

/**
 * Lets in someone who said they graduated from here, if the college's list
 * proves it. True when they are, or already were, confirmed.
 */
export async function confirmFromList(userId: string, campus: string): Promise<boolean> {
  const found = await describe(userId, campus);
  if (!found) return false;
  if (found.membership.alumniConfirmedAt) return true;
  const match = await findOnList(campus, found.person, found.emailIsTheirs);
  if (match?.strength !== 'proof') return false;
  await acceptAlum({ campus, userId, via: 'email', record: { id: String(match.record._id) } });
  return true;
}

/** The profile of a confirmed alum, made on first use for one who has none. Null for staff. */
export async function profileOf(userId: string, campus: string): Promise<IAlumniProfile | null> {
  const existing = await AlumniProfile.findOne({ campus, user: userId }).lean<IAlumniProfile>();
  if (existing) return existing;
  const found = await describe(userId, campus);
  if (!found?.membership.alumniConfirmedAt) return null;
  const match = await findOnList(campus, found.person, found.emailIsTheirs);
  const record = match?.strength === 'proof' ? { id: String(match.record._id) } : found.person;
  // Two pages opening at once both get here; the loser finds the winner's profile.
  await acceptAlum({ campus, userId, via: 'member', record }).catch(() => undefined);
  return AlumniProfile.findOne({ campus, user: userId }).lean<IAlumniProfile>();
}
