import mongoose, { Schema, type Model, type Types } from 'mongoose';

/** How one college finds one lesson: how many have done it, and how many had each question right the first time. Nobody is named, here or anywhere it is worked out from. */
export interface ILessonStat {
  _id: Types.ObjectId;
  campus: string;
  lesson: string;
  people: number;
  /** By the question's own name in the lesson. */
  right: Record<string, number>;
}

const LessonStatSchema = new Schema<ILessonStat>(
  {
    campus: { type: String, required: true, maxlength: 120 },
    lesson: { type: String, required: true, maxlength: 60 },
    people: { type: Number, default: 0 },
    right: { type: Schema.Types.Mixed, default: () => ({}) },
  },
  { minimize: false }
);
LessonStatSchema.index({ campus: 1, lesson: 1 }, { unique: true });

export default (mongoose.models.LessonStat as Model<ILessonStat>) ?? mongoose.model<ILessonStat>('LessonStat', LessonStatSchema);
