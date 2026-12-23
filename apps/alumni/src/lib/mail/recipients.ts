import { Types } from 'mongoose';
import { profilesWhere, recordsWhere, type Criteria } from '@campus/core/alumni/criteria';
import { env } from '@campus/core/env';
import { membersOf } from '@campus/core/membership/access';
import AlumniProfile from '@campus/core/models/AlumniProfile';
import AlumniRecord, { type IAlumniRecord } from '@campus/core/models/AlumniRecord';
import User from '@campus/core/models/User';
import { claimUrl } from '../joining/links';

/**
 * The kinds of email a college can send to many people. Each decides who may
 * be written to and on what basis, so choosing a kind is choosing its rules:
 * nobody can send news to people who never agreed to it by picking the wrong
 * list. A new kind is a new entry.
 */
export interface Recipient {
  /** Where to carry on from. */
  id: Types.ObjectId;
  email: string;
  name: string;
  action: { label: string; url: string };
}

export interface MailKind {
  label: string;
  hint: string;
  /** Said at the foot of every one of these emails. */
  because(college: string): string;
  count(campus: string, criteria: Criteria): Promise<number>;
  /** The next few after `after`, in a fixed order. */
  page(campus: string, criteria: Criteria, after: Types.ObjectId | null, limit: number): Promise<Recipient[]>;
  /** Called with the ones the email went to. */
  sent?(recipients: Recipient[]): Promise<void>;
}

const beyond = (after: Types.ObjectId | null) => (after ? [{ _id: { $gt: after } }] : []);

/** People the college knows and who have not joined, unless they asked to be left alone. */
const invitable = (campus: string, criteria: Criteria, after: Types.ObjectId | null = null) =>
  recordsWhere(campus, criteria, [
    { email: { $ne: '' }, claimedBy: { $exists: false }, disputedAt: { $exists: false }, erasureRequestedAt: { $exists: false } },
    ...beyond(after),
  ]);

/** Nobody in particular, so an employer someone hides cannot be used to pick them out, whoever is sending. */
const STRANGER = { userId: '', gradYear: null };

const subscribed = (campus: string, criteria: Criteria, after: Types.ObjectId | null = null) =>
  profilesWhere({ ...STRANGER, campus }, criteria, [{ collegeEmail: true }, ...beyond(after)], null);

export const MAIL_KINDS = {
  invite: {
    label: 'Invite people to join',
    hint: 'Goes to people on your list who have not joined. Each gets a personal link.',
    because: (college) => `You are getting this because ${college} has you on its list of alumni.`,
    count: (campus, criteria) => AlumniRecord.countDocuments(invitable(campus, criteria)),
    async page(campus, criteria, after, limit) {
      const rows = await AlumniRecord.find(invitable(campus, criteria, after)).sort({ _id: 1 }).limit(limit).lean<IAlumniRecord[]>();
      return rows.map((row) => ({ id: row._id, email: row.email, name: row.name, action: { label: 'Join now', url: claimUrl(row, 'email') } }));
    },
    async sent(recipients) {
      await AlumniRecord.updateMany({ _id: { $in: recipients.map((recipient) => recipient.id) } }, { $set: { invitedAt: new Date() } });
    },
  },
  news: {
    label: 'News for members',
    hint: 'Goes to people who have joined and agreed to news by email.',
    because: (college) => `You are getting this because you asked for news from ${college}.`,
    count: (campus, criteria) => AlumniProfile.countDocuments(subscribed(campus, criteria)),
    async page(campus, criteria, after, limit) {
      const profiles = await AlumniProfile.find(subscribed(campus, criteria, after)).sort({ _id: 1 }).limit(limit).select('user').lean();
      const users = await User.find({ _id: { $in: profiles.map((profile) => profile.user) }, ...membersOf(campus, { active: true }) }).select('name email').lean();
      const byId = new Map(users.map((user) => [String(user._id), user]));
      // A suspended member has no email here, and is passed over by whoever sends.
      return profiles.map((profile) => {
        const user = byId.get(String(profile.user));
        return { id: profile._id, email: user?.email ?? '', name: user?.name ?? '', action: { label: 'Open', url: `${env.APP_URL}/home` } };
      });
    },
  },
} as const satisfies Record<string, MailKind>;
export type MailKindId = keyof typeof MAIL_KINDS;
export const MAIL_KIND_IDS = Object.keys(MAIL_KINDS) as [MailKindId, ...MailKindId[]];
