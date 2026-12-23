import mongoose, { Schema, type Model, type Types } from 'mongoose';

export const CHAPTER_KINDS = ['city', 'industry', 'interest'] as const;
export type ChapterKind = (typeof CHAPTER_KINDS)[number];

/** A group of alumni within a college. People join it themselves; membership is on the profile. */
export interface IChapter {
  _id: Types.ObjectId;
  campus: string;
  name: string;
  kind: ChapterKind;
  about: string;
  createdBy: Types.ObjectId;
  archivedAt?: Date;
  createdAt: Date;
}

const ChapterSchema = new Schema<IChapter>(
  {
    campus: { type: String, required: true, maxlength: 120 },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    kind: { type: String, enum: CHAPTER_KINDS, default: 'city' },
    about: { type: String, default: '', trim: true, maxlength: 300 },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    archivedAt: { type: Date },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
ChapterSchema.index({ campus: 1, name: 1 }, { unique: true });

const Chapter = (mongoose.models.Chapter as Model<IChapter>) || mongoose.model<IChapter>('Chapter', ChapterSchema);
export default Chapter;
