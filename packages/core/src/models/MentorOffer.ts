import mongoose, { Schema, type Model, type Types } from 'mongoose';
import { ROLE_TRACKS, type RoleTrack } from '../constants';
import { FORMAT_IDS, type Format } from '../mentoring/formats';
import type { OfficeHours } from '../sessions/times';

/**
 * What an alum offers students of their college. Kept apart from the alumni
 * profile on purpose: that one says which alumni may see what, and students
 * are not alumni. They see this, and nothing else.
 */
export interface IMentorOffer {
  _id: Types.ObjectId;
  campus: string;
  user: Types.ObjectId;
  /** Taking new requests. Agreed to, and on record as a consent. */
  active: boolean;
  formats: Format[];
  /** One line on what they do, e.g. "Product manager at Acme". */
  headline: string;
  about: string;
  tracks: RoleTrack[];
  companies: string[];
  companyKeys: string[];
  city: string;
  /** On their own clock, in `timeZone`. */
  hours: OfficeHours[];
  timeZone: string;
  /** Most new requests in a calendar month. */
  monthlyLimit: number;
  /** Their standing room, if they have one. */
  meetingLink: string;
  createdAt: Date;
  updatedAt: Date;
}

const text = (maxlength: number) => ({ type: String, default: '', trim: true, maxlength });
const minute = { type: Number, required: true, min: 0, max: 1440 };

const MentorOfferSchema = new Schema<IMentorOffer>(
  {
    campus: { type: String, required: true, maxlength: 120 },
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    active: { type: Boolean, default: false },
    formats: [{ type: String, enum: FORMAT_IDS }],
    headline: text(120),
    about: text(600),
    tracks: [{ type: String, enum: ROLE_TRACKS }],
    companies: [{ type: String, trim: true, maxlength: 80 }],
    companyKeys: [{ type: String, maxlength: 80 }],
    city: text(80),
    hours: [{ _id: false, day: { type: Number, required: true, min: 0, max: 6 }, from: minute, to: minute }],
    timeZone: { type: String, required: true, maxlength: 60 },
    monthlyLimit: { type: Number, required: true, min: 1, max: 30 },
    meetingLink: text(500),
  },
  { timestamps: true }
);
MentorOfferSchema.index({ campus: 1, user: 1 }, { unique: true });
MentorOfferSchema.index({ campus: 1, active: 1 });
MentorOfferSchema.index({ user: 1 });

/** How many requests someone has had in a month. The limit is enforced on this, in one update. */
export interface IMentorMonth {
  _id: Types.ObjectId;
  campus: string;
  mentor: Types.ObjectId;
  /** `YYYY-MM`, in the college's time zone. */
  month: string;
  used: number;
}
const MentorMonthSchema = new Schema<IMentorMonth>({
  campus: { type: String, required: true, maxlength: 120 },
  mentor: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  month: { type: String, required: true, maxlength: 7 },
  used: { type: Number, default: 0, min: 0 },
});
MentorMonthSchema.index({ mentor: 1, campus: 1, month: 1 }, { unique: true });

export const MentorMonth = (mongoose.models.MentorMonth as Model<IMentorMonth>) || mongoose.model<IMentorMonth>('MentorMonth', MentorMonthSchema);
const MentorOffer = (mongoose.models.MentorOffer as Model<IMentorOffer>) || mongoose.model<IMentorOffer>('MentorOffer', MentorOfferSchema);
export default MentorOffer;
