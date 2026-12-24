import mongoose, { Schema, type Model, type Types } from 'mongoose';
import { ROLE_TRACKS, type RoleTrack } from '../constants';
import { CV_LIMITS, CV_SECTIONS, type CvContact, type CvEntry } from '../cv/content';

export interface CvVersion {
  _id: Types.ObjectId;
  name: string;
  track: RoleTrack | null;
  headline: string;
  leftOut: string[];
  createdAt: Date;
  updatedAt: Date;
}

/** Everything one person has written down for their CV at one college, and the versions they make of it. Nobody else reads it. */
export interface ICv {
  _id: Types.ObjectId;
  user: Types.ObjectId;
  campus: string;
  contact: CvContact;
  entries: CvEntry[];
  versions: CvVersion[];
  /** Goes up with every change to the content, so two open tabs cannot overwrite each other unnoticed. */
  revision: number;
  createdAt: Date;
  updatedAt: Date;
}

const text = (maxlength: number) => ({ type: String, default: '', maxlength });
const localId = { type: String, required: true, maxlength: 24 };
const CvSchema = new Schema<ICv>(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    campus: { type: String, required: true, maxlength: 120 },
    contact: { name: text(80), programme: text(80), phone: text(30), email: text(120), place: text(80), link: text(200) },
    entries: [{
      _id: false, id: localId, section: { type: String, enum: CV_SECTIONS, required: true }, title: { type: String, required: true, maxlength: 160 }, org: text(200), when: text(40), result: text(40),
      bullets: [{ _id: false, id: localId, text: text(CV_LIMITS.bullet) }],
    }],
    versions: [new Schema<CvVersion>(
      { name: { type: String, required: true, maxlength: 40 }, track: { type: String, enum: [...ROLE_TRACKS, null], default: null }, headline: text(160), leftOut: [{ type: String, maxlength: 24 }] },
      { timestamps: true }
    )],
    revision: { type: Number, default: 1 },
  },
  { timestamps: true }
);
CvSchema.index({ user: 1, campus: 1 }, { unique: true });
CvSchema.index({ campus: 1 });

const Cv = (mongoose.models.Cv as Model<ICv>) || mongoose.model<ICv>('Cv', CvSchema);
export default Cv;
