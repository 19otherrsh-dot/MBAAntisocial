import mongoose, { Schema, type Model, type Types } from 'mongoose';
import type { Exercise } from '../lessons/types';
import type { PortalId } from '../portals';

export interface CollegeLesson {
  /** Its name inside the unit. */
  key: string;
  title: string;
  /** Checked against `exerciseSchema` before they get here. */
  exercises: Exercise[];
}
/** Lessons a college wrote for its own students. They stand at the start of the path. */
export interface ICollegeUnit {
  _id: Types.ObjectId;
  campus: string;
  title: string;
  about: string;
  /** The fields it is for. None means everyone. */
  portals: PortalId[];
  lessons: CollegeLesson[];
  /** Students see it. */
  live: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const CollegeUnitSchema = new Schema<ICollegeUnit>(
  {
    campus: { type: String, required: true, maxlength: 120 },
    title: { type: String, required: true, maxlength: 60 },
    about: { type: String, default: '', maxlength: 100 },
    portals: { type: [String], default: [] },
    lessons: [{ _id: false, key: { type: String, required: true, maxlength: 12 }, title: { type: String, required: true, maxlength: 60 }, exercises: { type: [Schema.Types.Mixed], default: [] } }],
    live: { type: Boolean, default: false },
  },
  { timestamps: true }
);
CollegeUnitSchema.index({ campus: 1, _id: 1 });

export default (mongoose.models.CollegeUnit as Model<ICollegeUnit>) ?? mongoose.model<ICollegeUnit>('CollegeUnit', CollegeUnitSchema);
