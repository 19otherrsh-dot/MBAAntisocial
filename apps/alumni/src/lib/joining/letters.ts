import { sendEmail, type OutgoingEmail } from '@campus/core/email';
import type { Institute } from '@campus/core/institutes/directory';
import type { IAlumniRecord } from '@campus/core/models/AlumniRecord';
import AlumniRecord from '@campus/core/models/AlumniRecord';
import { claimUrl, type Handed } from './links';

/** How a college's own emails are signed. */
export const letterhead = (institute: Institute): NonNullable<OutgoingEmail['from']> => ({
  name: institute.name,
  ...(institute.branding.colour ? { colour: institute.branding.colour } : {}),
  ...(institute.alumniOffice.replyTo ? { replyTo: institute.alumniOffice.replyTo } : {}),
});

const first = (name: string) => name.split(' ')[0];

/** Emails someone the link to join with. Returns it when the email could not go, so staff can pass it on. */
export async function sendClaimLink(institute: Institute, record: Pick<IAlumniRecord, '_id' | 'name' | 'email'>, intro?: string): Promise<{ delivered: boolean; url: string | null }> {
  const delivered = Boolean(record.email) && (await sendEmail({
    to: record.email,
    from: letterhead(institute),
    subject: `Your link to join ${institute.name} alumni`,
    intro: intro ?? `Hi ${first(record.name)}, this link is yours alone. It takes you straight in, with your details already filled in.`,
    action: { label: 'Join now', url: claimUrl(record, 'email') },
    footnote: 'The link works for 60 days. If this is not you, open it and choose “Not me”.',
  }));
  if (delivered) await AlumniRecord.updateOne({ _id: record._id }, { $set: { invitedAt: new Date() } });
  return { delivered, url: delivered ? null : claimUrl(record, 'hand' satisfies Handed) };
}

/** Goes to an address a stranger typed, so it repeats nothing else they typed: a name can be a web address. */
export const sendConfirmRequest = (institute: Institute, to: string, url: string) =>
  sendEmail({
    to,
    from: letterhead(institute),
    subject: `Confirm your request to join ${institute.name} alumni`,
    intro: 'Hi, confirm this is your address and we will pass your request on.',
    action: { label: 'Confirm my address', url },
    footnote: 'This link works for 7 days. If you did not ask to join, ignore this email.',
  });

export const sendAlreadyMember = (institute: Institute, to: string, name: string, url: string) =>
  sendEmail({
    to,
    from: letterhead(institute),
    subject: `You are already in ${institute.name} alumni`,
    intro: `Hi ${first(name)}, someone asked to join with this address, and you already have an account. Sign in as usual. If you forgot your password, you can reset it there.`,
    action: { label: 'Sign in', url },
    footnote: 'If this was not you, ignore this email. Nothing has changed.',
  });

export const sendWelcome = (institute: Institute, to: string, name: string, url: string) =>
  sendEmail({
    to,
    from: letterhead(institute),
    subject: `You are in: ${institute.name} alumni`,
    intro: `Hi ${first(name)}, your request was approved. Sign in to find your batch.`,
    action: { label: 'Open', url },
    footnote: 'You are getting this because you asked to join.',
  });
