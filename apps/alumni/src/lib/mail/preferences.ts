import { choose } from '@campus/core/alumni/consent';
import { ApiError } from '@campus/core/api/errors';
import { env } from '@campus/core/env';
import { instituteFor } from '@campus/core/institutes/directory';
import { MailSuppression } from '@campus/core/models/Campaign';
import User from '@campus/core/models/User';
import { openLink, signLink } from '@campus/core/security/signed';

/** Stopping a college's emails: one press, no sign-in, for as long as the email is kept. */
const token = (campus: string, email: string) => signLink('unsubscribe', [campus, email]);
export const unsubscribeUrl = (campus: string, email: string) => `${env.APP_URL}/unsubscribe?token=${token(campus, email)}`;

/** Lets mail apps show their own unsubscribe button (RFC 8058). */
export const unsubscribeHeaders = (campus: string, email: string) => ({
  'List-Unsubscribe': `<${env.APP_URL}/api/unsubscribe?token=${token(campus, email)}>`,
  'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
});

function open(raw: string): [campus: string, email: string] {
  const parts = openLink('unsubscribe', raw);
  if (parts?.length !== 2) throw ApiError.notFound('That link is not complete. Open it from the email again.');
  return parts as [string, string];
}

export async function whoIsUnsubscribing(raw: string) {
  const [campus, email] = open(raw);
  return { college: (await instituteFor(campus)).name, email };
}

export async function unsubscribe(raw: string): Promise<void> {
  const [campus, email] = open(raw);
  await MailSuppression.updateOne({ campus, email }, { $setOnInsert: { reason: 'unsubscribed' } }, { upsert: true });
  const user = await User.exists({ email });
  if (user) await choose(String(user._id), campus, 'college_email', false, 'unsubscribe');
}
