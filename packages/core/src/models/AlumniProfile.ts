import mongoose, { Schema, type Model, type Types } from 'mongoose';
import { HELP_TOPIC_IDS, type HelpTopic } from '../alumni/topics';
import type { Visits } from '../reporting/visits';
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
  /** The days they first, next and last came. Enough to count who comes back, and no more: see `reporting/visits`. */
  visits?: Visits;
  /** When they last changed what it says about them. */
  detailsAt?: Date;
  /** What it is found by, kept by `alumni/findable`: what anyone may read, and where they work. Never sent to anyone. */
  words?: string[];
  workWords?: string[];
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
    visits: { type: new Schema({ first: { type: Date, required: true }, second: Date, last: { type: Date, required: true } }, { _id: false }) },
    detailsAt: { type: Date },
    words: { type: [String], select: false },
    workWords: { type: [String], select: false },
  },
  { timestamps: true }
);
AlumniProfileSchema.index({ campus: 1, user: 1 }, { unique: true });
AlumniProfileSchema.index({ user: 1 });
/** In the order the directory shows them, so a page of it is read and nothing else. Also the shortest way to count them. */
export const DIRECTORY_ORDER = { campus: 1, listed: 1, name: 1, _id: 1 } as const;
AlumniProfileSchema.index(DIRECTORY_ORDER);
AlumniProfileSchema.index({ campus: 1, listed: 1, words: 1 });
AlumniProfileSchema.index({ campus: 1, listed: 1, workWords: 1 });
AlumniProfileSchema.index({ campus: 1, gradYear: 1 });
AlumniProfileSchema.index({ campus: 1, chapters: 1 });
AlumniProfileSchema.index({ campus: 1, createdAt: 1 });

const AlumniProfile =
  (mongoose.models.AlumniProfile as Model<IAlumniProfile>) || mongoose.model<IAlumniProfile>('AlumniProfile', AlumniProfileSchema);
export default AlumniProfile;
