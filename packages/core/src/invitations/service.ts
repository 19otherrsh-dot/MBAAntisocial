import type { Types } from 'mongoose';
import Invitation, { type IInvitation } from '../models/Invitation';
import User from '../models/User';
import { ApiError } from '../api/errors';
import { recordAudit } from '../audit';
import { OFFICE_ROLES, ROLE_META, STAFF_ROLES, type UserRole } from '../constants';
import { sendEmail, sendVerificationEmail } from '../email';
import { CURRENT_APP, mayUse } from '../apps';
import { env } from '../env';
import { instituteFor, type Institute } from '../institutes/directory';
import type { AppId } from '../models/Institute';
import { membershipAt } from '../membership/access';
import { joinCollege } from '../membership/service';
import { assertRoomForMember } from '../plans/usage';
import { hashToken, issueToken, VERIFY_EMAIL_TTL_MS } from '../tokens';
import { assertOffered, portalsAt, usualPortalAt } from '../portals/offered';
import { place, type Studies } from '../portals/studies';

const INVITATION_TTL_MS = 14 * 24 * 3_600_000;

export interface Inviter {
  id: string;
  name: string;
  role: string;
}

/** The app to send someone to: this one if they could use it, else another that is set up, else this one after all. */
function inviteOrigin(institute: Institute, role: UserRole): string {
  const urls: Record<AppId, string | undefined> = { student: env.STUDENT_APP_URL, alumni: env.ALUMNI_APP_URL, [CURRENT_APP]: env.APP_URL };
  const apps = [CURRENT_APP, ...(Object.keys(urls) as AppId[])];
  return urls[apps.find((app) => urls[app] && mayUse(app, institute, { role })) ?? CURRENT_APP]!;
}

/**
 * Invites an address to a college. The caller has already been checked: a
 * college admin for their own college, or the platform team for any.
 *
 * Returns the link only when it could not be emailed, so an admin can pass it
 * on. A link that was emailed is never shown to anyone else, because following
 * it is what proves the address.
 */
export async function invite(by: Inviter, input: { campus: string; email: string; role: UserRole }) {
  const email = input.email.toLowerCase();
  const institute = await instituteFor(input.campus);
  const existing = await User.findOne({ email }).select('name campus batch portal course department years year senior role memberships').lean();
  if (existing && membershipAt(existing, input.campus)) {
    throw ApiError.conflict(`${existing.name} is already a member. Change their role under People instead.`);
  }

  const { raw, tokenHash, expiresAt } = issueToken(INVITATION_TTL_MS);
  // One live link per person per college.
  await Invitation.deleteMany({ email, campus: input.campus, acceptedAt: { $exists: false } });
  const invitation = await Invitation.create({ email, campus: input.campus, role: input.role, tokenHash, expiresAt, invitedBy: by.id });

  const url = `${inviteOrigin(institute, input.role)}/invite?token=${encodeURIComponent(raw)}`;
  const delivered = await sendEmail({
    to: email,
    subject: `Join ${institute.name}`,
    intro: `${by.name} invited you to join ${institute.name} as ${ROLE_META[input.role].label.toLowerCase()}.`,
    action: { label: 'Accept the invitation', url },
    footnote: 'This link is for you alone and works for 14 days. If you were not expecting it, ignore this email.',
  });
  if (delivered) await Invitation.updateOne({ _id: invitation._id }, { $set: { delivered: true } });

  await recordAudit({
    actor: { ...by, campus: input.campus },
    action: 'member.invited',
    target: { type: 'invitation', id: String(invitation._id), label: email },
    detail: { role: input.role },
  });
  return { id: String(invitation._id), delivered, url: delivered ? null : url };
}

const live = () => ({ acceptedAt: { $exists: false }, expiresAt: { $gt: new Date() } });

export async function pendingInvitations(campus: string) {
  const rows = await Invitation.find({ campus, ...live() }).sort({ createdAt: -1 }).limit(100).lean();
  return rows.map((row) => ({ _id: String(row._id), email: row.email, role: row.role, delivered: row.delivered, expiresAt: row.expiresAt }));
}

export async function cancelInvitation(by: Inviter, campus: string, id: string): Promise<void> {
  const removed = await Invitation.findOneAndDelete({ _id: id, campus, ...live() }).lean();
  if (!removed) throw ApiError.notFound('That invitation was already used or cancelled.');
  await recordAudit({
    actor: { ...by, campus },
    action: 'invitation.cancelled',
    target: { type: 'invitation', id, label: removed.email },
  });
}

async function openInvitation(raw: string): Promise<IInvitation> {
  const invitation = await Invitation.findOne({ tokenHash: hashToken(raw), ...live() }).lean();
  if (!invitation) throw ApiError.notFound('That invitation has expired or was already used. Ask for a new one.');
  if ((await instituteFor(invitation.campus)).status !== 'active') {
    throw ApiError.forbidden('That college is not open right now.');
  }
  return invitation;
}

/** What the invitation page shows. Only someone holding the link can ask. */
export async function previewInvitation(raw: string) {
  const invitation = await openInvitation(raw);
  const institute = await instituteFor(invitation.campus);
  return {
    college: institute.name,
    email: invitation.email,
    role: invitation.role,
    portals: portalsAt(institute),
    hasAccount: Boolean(await User.exists({ email: invitation.email })),
  };
}

/** Uses the invitation up, does the joining, and puts it back if that fails. */
async function redeem<T>(invitation: IInvitation, join: () => Promise<T>): Promise<T> {
  await assertRoomForMember(invitation.campus);
  const claimed = await Invitation.updateOne({ _id: invitation._id, ...live() }, { $set: { acceptedAt: new Date() } });
  if (claimed.modifiedCount === 0) throw ApiError.conflict('That invitation was just used.');
  try {
    return await join();
  } catch (error) {
    await Invitation.updateOne({ _id: invitation._id }, { $unset: { acceptedAt: 1 } });
    throw error;
  }
}

/** Students say what they study. Alumni give their batch, which may be long ago. Staff are asked for neither. */
export interface Standing {
  batch?: string;
  studies?: Studies;
}

/** Staff have no batch of their own; everyone else gives theirs, or keeps what is on their account. */
async function standingOf(invitation: IInvitation, given: Standing, account?: { batch: string }) {
  const institute = await instituteFor(invitation.campus);
  if (given.studies) assertOffered(institute, given.studies.portal);
  const placed = place(given.studies ?? { portal: usualPortalAt(institute), course: '', department: '', years: 3, year: invitation.role === 'student' ? 1 : 3 });
  const staff = STAFF_ROLES.includes(invitation.role) || OFFICE_ROLES.includes(invitation.role);
  return {
    ...placed,
    batch: staff ? 'Staff' : given.studies ? placed.batch : (given.batch ?? account?.batch ?? placed.batch),
    // Someone invited as a student who is far enough along can host, the same as after signing up.
    role: invitation.role === 'student' && placed.senior ? ('mentor' as const) : invitation.role,
  };
}

/** An alum an admin invited is one the college vouches for. */
const vouchedFor = (invitation: IInvitation) =>
  invitation.role === 'alumni' ? { alumniConfirmedAt: new Date(), alumniConfirmedBy: invitation.invitedBy } : {};

const joined = (person: { _id: Types.ObjectId; name: string }, invitation: IInvitation) =>
  recordAudit({
    actor: { id: String(person._id), name: person.name, role: invitation.role, campus: invitation.campus },
    action: 'member.joined',
    target: { type: 'user', id: String(person._id), label: person.name },
    detail: { role: invitation.role },
  });

/** Someone who already has an account joins another college with it. */
export async function acceptAsMember(raw: string, userId: string, standing: Standing) {
  const invitation = await openInvitation(raw);
  const user = await User.findById(userId).select('name email batch year').lean();
  if (!user || user.email !== invitation.email) {
    throw ApiError.forbidden(`This invitation is for ${invitation.email}. Sign in with that address to accept it.`);
  }
  // Worked out first, so that a field the college does not have leaves the invitation unused.
  const theirs = await standingOf(invitation, standing, user);
  await redeem(invitation, () =>
    joinCollege(userId, {
      campus: invitation.campus,
      ...theirs,
      ...vouchedFor(invitation),
    })
  );
  await joined(user, invitation);
  const fresh = await User.findById(userId).select('campus batch portal course department years year senior role memberships').lean();
  return { membershipId: String(membershipAt(fresh!, invitation.campus)!._id) };
}

/** Someone new creates their account from the invitation. The address is the invitation's, not theirs to choose. */
export async function acceptAsNewcomer(raw: string, input: Standing & { name: string; password: string }) {
  const invitation = await openInvitation(raw);
  if (await User.exists({ email: invitation.email })) {
    throw ApiError.conflict('You already have an account. Sign in to accept this invitation.');
  }
  // A link that was emailed proves the address. One that was passed on does not.
  const verification = !invitation.delivered && env.requireEmailVerification ? issueToken(VERIFY_EMAIL_TTL_MS) : null;
  const standing = await standingOf(invitation, input);
  const user = await redeem(invitation, () =>
    User.create({
      name: input.name,
      email: invitation.email,
      password: input.password,
      campus: invitation.campus,
      ...standing,
      badges: invitation.role === 'alumni' ? ['alumni'] : [],
      ...vouchedFor(invitation),
      ...(invitation.delivered ? { emailVerifiedAt: new Date() } : {}),
      ...(verification ? { emailVerification: { tokenHash: verification.tokenHash, expiresAt: verification.expiresAt } } : {}),
    })
  );
  if (verification) await sendVerificationEmail(user.email, user.name, verification.raw);
  await joined(user, invitation);
  return { email: user.email, verificationRequired: Boolean(verification) };
}
