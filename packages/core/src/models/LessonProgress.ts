import mongoose, { Schema, type Model, type Types } from 'mongoose';

/** How far someone is with one lesson, or with the review at the end of a unit. */
export interface ILessonProgress {
  _id: Types.ObjectId;
  user: Types.ObjectId;
  /** The lesson's own name, from the course. */
  lesson: string;
  /** The most they have had, of three. None: only its mistakes are known, from a review. */
  stars: number;
  times: number;
  /** What they got wrong and have not yet put right. */
  missed: string[];
  createdAt: Date;
  updatedAt: Date;
}

const LessonProgressSchema = new Schema<ILessonProgress>(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    lesson: { type: String, required: true, maxlength: 60 },
    stars: { type: Number, default: 0, min: 0, max: 3 },
    times: { type: Number, default: 0 },
    missed: { type: [String], default: [] },
  },
  { timestamps: true }
);
LessonProgressSchema.index({ user: 1, lesson: 1 }, { unique: true });

export default (mongoose.models.LessonProgress as Model<ILessonProgress>) ?? mongoose.model<ILessonProgress>('LessonProgress', LessonProgressSchema);
