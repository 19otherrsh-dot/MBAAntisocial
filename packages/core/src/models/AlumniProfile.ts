import mongoose, { Schema, type Model, type Types } from 'mongoose';
import { HELP_TOPIC_IDS, type HelpTopic } from '../alumni/topics';
import { GUARDED, LEVEL_IDS, type Guarded, type Level } from '../alumni/visibility';

/** How someone was accepted as a graduate of this college. */
export const JOINED_VIA = ['link', 'email', 'vouched', 'office', 'member'] as const;
export type JoinedVia = (typeof JOINED_VIA)[number];

/** A graduate as they describe themselves, at one college. */
export interface IAlumniProfile {
  _id: Types.ObjectId;
  campus: string;
  user: Types.ObjectId;
  /** Copied from the account by `account/rename`, so the directory can search and sort by it. */
  name: string;
  programme: string;
  department: string;
  gradYear: number;
  employer: string;
  jobTitle: string;
  industry: string;
  city: string;
  phone: string;
  about: string;
  skills: string[];
  helpWith: HelpTopic[];
  chapters: Types.ObjectId[];
  /** Who may read each of the guarded fields. */
  visibility: Record<Guarded, Level>;
  /** In the directory. Off until they agree to it. */
  listed: boolean;
  /** Agreed to news by email from the college. */
  collegeEmail: boolean;
  joinedVia: JoinedVia;
  createdAt: Date;
  updatedAt: Date;
}

const text = (maxlength: number) => ({ type: String, default: '', trim: true, maxlength });
const visibility = Object.fromEntries(
  Object.entries(GUARDED).map(([field, { initial }]) => [field, { type: String, enum: LEVEL_IDS, default: initial }])
);

const AlumniProfileSchema = new Schema<IAlumniProfile>(
  {
    campus: { type: String, required: true, maxlength: 120 },
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    programme: text(120),
    department: text(120),
    gradYear: { type: Number, required: true, min: 1900, max: 2100 },
    employer: text(160),
    jobTitle: text(160),
    industry: text(80),
    city: text(80),
    phone: text(30),
    about: text(600),
    skills: [{ type: String, trim: true, maxlength: 40 }],
    helpWith: [{ type: String, enum: HELP_TOPIC_IDS }],
    chapters: [{ type: Schema.Types.ObjectId, ref: 'Chapter' }],
    visibility,
    listed: { type: Boolean, default: false },
    collegeEmail: { type: Boolean, default: false },
    joinedVia: { type: String, enum: JOINED_VIA, required: true },
  },
  { timestamps: true }
);
AlumniProfileSchema.index({ campus: 1, user: 1 }, { unique: true });
AlumniProfileSchema.index({ user: 1 });
AlumniProfileSchema.index({ campus: 1, listed: 1, name: 1 });
AlumniProfileSchema.index({ campus: 1, gradYear: 1 });
AlumniProfileSchema.index({ campus: 1, chapters: 1 });

const AlumniProfile =
  (mongoose.models.AlumniProfile as Model<IAlumniProfile>) || mongoose.model<IAlumniProfile>('AlumniProfile', AlumniProfileSchema);
export default AlumniProfile;
