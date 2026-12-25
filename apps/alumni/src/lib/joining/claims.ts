import { Types } from 'mongoose';
import { acceptAlum, type Acceptance } from '@campus/core/alumni/accept';
import { recordJoining, type Choices } from '@campus/core/alumni/consent';
import { ApiError } from '@campus/core/api/errors';
import { sendVerificationEmail } from '@campus/core/email';
import { env } from '@campus/core/env';
import type { Language } from '@campus/core/i18n/languages';
import { membershipAt } from '@campus/core/membership/access';
import AlumniRecord from '@campus/core/models/AlumniRecord';
import { MailSuppression } from '@campus/core/models/Campaign';
import User from '@campus/core/models/User';
import { assertRoomForMember } from '@campus/core/plans/usage';
import { issueToken, VERIFY_EMAIL_TTL_MS } from '@campus/core/tokens';
import { openClaim } from './links';

/** Joining with a personal link. */
export type Corrections = NonNullable<Acceptance['corrections']>;

/** "Is this you?" Only what someone needs to recognise themselves; the phone number on file is not shown. */
export async function previewClaim(token: string) {
  const { record, handed, institute } = await openClaim(token);
  const { name, email, programme, gradYear, employer, jobTitle, city } = record;
  return {
    college: institute.name, name, email, programme, gradYear, employer, jobTitle, city,
    /** An address the link did not go to can still be changed. */
    emailIsFixed: handed === 'email' && Boolean(email),
    hasAccount: Boolean(email && (await User.exists({ email }))),
  };
}

export async function claimAsNewcomer(token: string, input: { name: string; email: string; password: string; corrections: Corrections; choices: Choices; language: Language }) {
  const { record, handed, institute } = await openClaim(token);
  const proven = handed === 'email' && Boolean(record.email);
  const email = proven ? record.email : input.email;
  if (!email) throw ApiError.unprocessable('Some fields need fixing.', { email: 'Enter your email.' });
  if (await User.exists({ email })) throw ApiError.conflict('You already have an account with that address. Sign in to join with it.');
  await assertRoomForMember(institute.key);

  const verification = !proven && env.requireEmailVerification ? issueToken(VERIFY_EMAIL_TTL_MS) : null;
  const _id = new Types.ObjectId();
  await acceptAlum(
    { campus: institute.key, userId: String(_id), via: 'link', record: { id: String(record._id) }, corrections: input.corrections },
    async (standing) => {
      await User.create({
        _id, name: input.name, email, password: input.password, campus: institute.key, badges: ['alumni'], ...standing,
        ...(proven ? { emailVerifiedAt: new Date() } : {}),
        ...(verification ? { emailVerification: { tokenHash: verification.tokenHash, expiresAt: verification.expiresAt } } : {}),
      });
    }
  );
  await recordJoining(String(_id), institute.key, input.choices, input.language);
  if (verification) await sendVerificationEmail(email, input.name, verification.raw);
  return { email, verificationRequired: Boolean(verification) };
}

/** Someone who already has an account: at another college, or as a student here who has since graduated. */
export async function claimAsMember(token: string, userId: string, input: { corrections: Corrections; choices: Choices; language: Language }) {
  const { record, institute } = await openClaim(token);
  await acceptAlum({ campus: institute.key, userId, via: 'link', record: { id: String(record._id) }, corrections: input.corrections });
  await recordJoining(userId, institute.key, input.choices, input.language);
  const fresh = await User.findById(userId).select('campus batch portal course department years year senior role memberships').lean();
  return { membershipId: String(membershipAt(fresh!, institute.key)!._id) };
}

/** "Not me": the college has the wrong address. It stops writing there, and staff are shown which record to fix. */
export async function denyClaim(token: string): Promise<void> {
  const { record } = await openClaim(token);
  await AlumniRecord.updateOne({ _id: record._id }, { $set: { disputedAt: new Date() } });
  if (record.email) {
    await MailSuppression.updateOne({ campus: record.campus, email: record.email }, { $setOnInsert: { reason: 'not_theirs' } }, { upsert: true });
  }
}
