import mongoose, { Schema, type Model, type Types } from 'mongoose';
import { ROLE_TRACKS, type RoleTrack } from '../constants';
import { REFERRAL_STATUSES, type ReferralStatus } from '../referrals/states';

/** A job an alum can refer someone for. */
export interface IReferralOpening {
  _id: Types.ObjectId;
  campus: string;
  author: Types.ObjectId;
  title: string;
  company: string;
  companyKey: string;
  track: RoleTrack;
  location: string;
  description: string;
  /** The company's own advert, if there is one. */
  link: string;
  closesAt: Date;
  /** Closed early by the author, or by staff. */
  closedAt?: Date;
  /** Most students who may ask, and how many have. */
  limit: number;
  asked: number;
  createdAt: Date;
  updatedAt: Date;
}
const ReferralOpeningSchema = new Schema<IReferralOpening>(
  {
    campus: { type: String, required: true, maxlength: 120 },
    author: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    company: { type: String, required: true, trim: true, maxlength: 80 },
    companyKey: { type: String, required: true, maxlength: 80 },
    track: { type: String, enum: ROLE_TRACKS, required: true },
    location: { type: String, default: '', trim: true, maxlength: 80 },
    description: { type: String, required: true, trim: true, maxlength: 2000 },
    link: { type: String, default: '', maxlength: 500 },
    closesAt: { type: Date, required: true },
    closedAt: { type: Date },
    limit: { type: Number, required: true, min: 1, max: 50 },
    asked: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);
ReferralOpeningSchema.index({ campus: 1, closesAt: 1 });
ReferralOpeningSchema.index({ campus: 1, companyKey: 1 });
ReferralOpeningSchema.index({ author: 1, createdAt: -1 });

/** One student asking to be referred for one opening. */
export interface IReferralRequest {
  _id: Types.ObjectId;
  campus: string;
  opening: Types.ObjectId;
  /** Copied from the opening, for counting. */
  author: Types.ObjectId;
  student: Types.ObjectId;
  note: string;
  /** The file, for as long as it exists. */
  cv?: Types.ObjectId;
  cvName: string;
  status: ReferralStatus;
  /** Set once the alum has actually put them forward. */
  referredAt?: Date;
  history: Array<{ status: ReferralStatus; by: Types.ObjectId; note: string; at: Date }>;
  createdAt: Date;
  updatedAt: Date;
}
const ReferralRequestSchema = new Schema<IReferralRequest>(
  {
    campus: { type: String, required: true, maxlength: 120 },
    opening: { type: Schema.Types.ObjectId, ref: 'ReferralOpening', required: true },
    author: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    student: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    note: { type: String, required: true, trim: true, maxlength: 1000 },
    cv: { type: Schema.Types.ObjectId, ref: 'CvFile' },
    cvName: { type: String, default: '', maxlength: 120 },
    status: { type: String, enum: REFERRAL_STATUSES, default: 'asked' },
    referredAt: { type: Date },
    history: [{ _id: false, status: { type: String, enum: REFERRAL_STATUSES }, by: { type: Schema.Types.ObjectId, ref: 'User' }, note: { type: String, default: '', maxlength: 500 }, at: { type: Date, default: Date.now } }],
  },
  { timestamps: true }
);
// One go at each opening.
ReferralRequestSchema.index({ opening: 1, student: 1 }, { unique: true });
ReferralRequestSchema.index({ student: 1, createdAt: -1 });
ReferralRequestSchema.index({ author: 1, status: 1 });
ReferralRequestSchema.index({ cv: 1 }, { sparse: true });
ReferralRequestSchema.index({ campus: 1, status: 1 });
ReferralRequestSchema.index({ status: 1, createdAt: 1 });
ReferralRequestSchema.index({ status: 1, updatedAt: 1 });

/** Someone's CV. Read only through `referrals/cvs`, which checks who is asking. */
export interface ICvFile {
  _id: Types.ObjectId;
  campus: string;
  user: Types.ObjectId;
  name: string;
  size: number;
  data: Buffer;
  /** Printed from this version in the CV studio, to go with one request, rather than uploaded. */
  version?: Types.ObjectId;
  createdAt: Date;
}
const CvFileSchema = new Schema<ICvFile>(
  {
    campus: { type: String, required: true, maxlength: 120 },
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true, maxlength: 120 },
    size: { type: Number, required: true },
    // Never fetched unless asked for by name.
    data: { type: Buffer, required: true, select: false },
    version: { type: Schema.Types.ObjectId },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
CvFileSchema.index({ user: 1, createdAt: -1 });

export const ReferralOpening =
  (mongoose.models.ReferralOpening as Model<IReferralOpening>) || mongoose.model<IReferralOpening>('ReferralOpening', ReferralOpeningSchema);
export const ReferralRequest =
  (mongoose.models.ReferralRequest as Model<IReferralRequest>) || mongoose.model<IReferralRequest>('ReferralRequest', ReferralRequestSchema);
export const CvFile = (mongoose.models.CvFile as Model<ICvFile>) || mongoose.model<ICvFile>('CvFile', CvFileSchema);
