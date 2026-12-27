import mongoose, { Schema, type Model, type Types } from 'mongoose';
import type { Criteria } from '../alumni/criteria';

export const CAMPAIGN_STATUSES = ['sending', 'paused', 'sent', 'stopped'] as const;
export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number];

/** One email to many people. */
export interface ICampaign {
  _id: Types.ObjectId;
  campus: string;
  /** Who it goes to, and on what basis: `invite` or `news`. See the app's `mail/recipients`. */
  kind: string;
  subject: string;
  body: string;
  criteria: Criteria;
  /** In words, as it was when sent. */
  audienceLabel: string;
  status: CampaignStatus;
  /** Why it is waiting or stopped early. */
  statusNote: string;
  counts: { sent: number; skipped: number; failed: number; bounced: number; complained: number };
  createdBy: Types.ObjectId;
  createdByName: string;
  finishedAt?: Date;
  createdAt: Date;
}

const count = { type: Number, default: 0 };
const CampaignSchema = new Schema<ICampaign>(
  {
    campus: { type: String, required: true, maxlength: 120 },
    kind: { type: String, required: true, maxlength: 20 },
    subject: { type: String, required: true, trim: true, maxlength: 150 },
    body: { type: String, required: true, trim: true, maxlength: 10_000 },
    criteria: { type: Schema.Types.Mixed, default: {} },
    audienceLabel: { type: String, default: '', maxlength: 300 },
    status: { type: String, enum: CAMPAIGN_STATUSES, default: 'sending' },
    statusNote: { type: String, default: '', maxlength: 300 },
    counts: { sent: count, skipped: count, failed: count, bounced: count, complained: count },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    createdByName: { type: String, default: '', maxlength: 120 },
    finishedAt: { type: Date },
  },
  { timestamps: { createdAt: true, updatedAt: false }, minimize: false }
);
CampaignSchema.index({ campus: 1, createdAt: -1 });

/**
 * One email to one person. The unique index is what stops anyone getting the
 * same message twice, and the rest is how the per-person and per-day caps are
 * counted and a bounce is traced back.
 */
export interface IMailDelivery {
  _id: Types.ObjectId;
  campus: string;
  campaign: Types.ObjectId;
  email: string;
  providerId?: string;
  status: 'sending' | 'sent' | 'failed' | 'bounced' | 'complained';
  createdAt: Date;
}
const MailDeliverySchema = new Schema<IMailDelivery>(
  {
    campus: { type: String, required: true, maxlength: 120 },
    campaign: { type: Schema.Types.ObjectId, ref: 'Campaign', required: true },
    email: { type: String, required: true, lowercase: true, maxlength: 200 },
    providerId: { type: String, maxlength: 100 },
    status: { type: String, enum: ['sending', 'sent', 'failed', 'bounced', 'complained'], default: 'sending' },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
MailDeliverySchema.index({ campaign: 1, email: 1 }, { unique: true });
MailDeliverySchema.index({ campus: 1, email: 1, createdAt: -1 });
MailDeliverySchema.index({ campus: 1, createdAt: -1 });
MailDeliverySchema.index({ email: 1 });
MailDeliverySchema.index({ providerId: 1 }, { partialFilterExpression: { providerId: { $exists: true } } });
MailDeliverySchema.index({ createdAt: 1 }, { expireAfterSeconds: 180 * 24 * 60 * 60 });

/** An address not to write to. `campus: '*'` means nobody may: the mailbox does not exist. */
export interface IMailSuppression {
  _id: Types.ObjectId;
  campus: string;
  email: string;
  reason: 'unsubscribed' | 'bounced' | 'complained' | 'not_theirs' | 'left';
  createdAt: Date;
}
const MailSuppressionSchema = new Schema<IMailSuppression>(
  {
    campus: { type: String, required: true, maxlength: 120 },
    email: { type: String, required: true, lowercase: true, maxlength: 200 },
    reason: { type: String, enum: ['unsubscribed', 'bounced', 'complained', 'not_theirs', 'left'], required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
MailSuppressionSchema.index({ email: 1, campus: 1 }, { unique: true });
// Which addresses on a college's list no longer work, for how good the list is.
MailSuppressionSchema.index({ campus: 1, reason: 1, email: 1 });

/** A saved choice of people, for the records screen and for email. */
export interface ISegment {
  _id: Types.ObjectId;
  campus: string;
  name: string;
  criteria: Criteria;
  createdBy: Types.ObjectId;
  createdAt: Date;
}
const SegmentSchema = new Schema<ISegment>(
  {
    campus: { type: String, required: true, maxlength: 120 },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    criteria: { type: Schema.Types.Mixed, default: {} },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false }, minimize: false }
);
SegmentSchema.index({ campus: 1, name: 1 }, { unique: true });

const Campaign = (mongoose.models.Campaign as Model<ICampaign>) || mongoose.model<ICampaign>('Campaign', CampaignSchema);
export const MailDelivery =
  (mongoose.models.MailDelivery as Model<IMailDelivery>) || mongoose.model<IMailDelivery>('MailDelivery', MailDeliverySchema);
export const MailSuppression =
  (mongoose.models.MailSuppression as Model<IMailSuppression>) || mongoose.model<IMailSuppression>('MailSuppression', MailSuppressionSchema);
export const Segment = (mongoose.models.Segment as Model<ISegment>) || mongoose.model<ISegment>('Segment', SegmentSchema);
export default Campaign;
