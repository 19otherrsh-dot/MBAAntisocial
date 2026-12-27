import mongoose, { Schema, type Model, type Types } from 'mongoose';
import { PRACTICE_KINDS, type PracticeKind } from '../practice/kinds';

export interface PracticeMember {
  user: Types.ObjectId;
  joinedAt: Date;
  /** Said they had arrived. */
  hereAt?: Date;
  /** Has marked everyone else. */
  ratedAt?: Date;
}

/** Classmates practising together, once. Its status is worked out from these times; see `practice/kinds`. */
export interface IPracticeGroup {
  _id: Types.ObjectId;
  campus: string;
  kind: PracticeKind;
  /** From the library, or empty when they brought their own or are being surprised. */
  topicId: string;
  title: string;
  /** The topic is drawn when it starts. */
  surprise: boolean;
  host: Types.ObjectId;
  startsAt: Date;
  /** Length of the main part. */
  minutes: number;
  seats: number;
  /** A room, or a link. */
  place: string;
  members: PracticeMember[];
  startedAt?: Date;
  endedAt?: Date;
  cancelledAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}
const PracticeGroupSchema = new Schema<IPracticeGroup>(
  {
    campus: { type: String, required: true, maxlength: 120 },
    kind: { type: String, enum: PRACTICE_KINDS, required: true },
    topicId: { type: String, default: '', maxlength: 40 },
    title: { type: String, default: '', trim: true, maxlength: 160 },
    surprise: { type: Boolean, default: false },
    host: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    startsAt: { type: Date, required: true },
    minutes: { type: Number, required: true, min: 5, max: 60 },
    seats: { type: Number, required: true, min: 2, max: 12 },
    place: { type: String, required: true, trim: true, maxlength: 300 },
    members: [{ _id: false, user: { type: Schema.Types.ObjectId, ref: 'User', required: true }, joinedAt: { type: Date, default: Date.now }, hereAt: { type: Date }, ratedAt: { type: Date } }],
    startedAt: { type: Date },
    endedAt: { type: Date },
    cancelledAt: { type: Date },
  },
  { timestamps: true }
);
PracticeGroupSchema.index({ campus: 1, startsAt: 1 });
PracticeGroupSchema.index({ startsAt: 1 });
PracticeGroupSchema.index({ startedAt: 1 }, { sparse: true });
PracticeGroupSchema.index({ 'members.user': 1, startsAt: -1 });

/** What one person thought of another, after one practice. The other sees it without a name. */
export interface IPracticeRating {
  _id: Types.ObjectId;
  campus: string;
  group: Types.ObjectId;
  kind: PracticeKind;
  from: Types.ObjectId;
  to: Types.ObjectId;
  scores: Map<string, number> | Record<string, number>;
  note: string;
  hiddenAt?: Date;
  createdAt: Date;
}
const PracticeRatingSchema = new Schema<IPracticeRating>(
  {
    campus: { type: String, required: true, maxlength: 120 },
    group: { type: Schema.Types.ObjectId, ref: 'PracticeGroup', required: true },
    kind: { type: String, enum: PRACTICE_KINDS, required: true },
    from: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    to: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    scores: { type: Map, of: { type: Number, min: 1, max: 5 }, required: true },
    note: { type: String, default: '', trim: true, maxlength: 500 },
    hiddenAt: { type: Date },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
PracticeRatingSchema.index({ group: 1, from: 1, to: 1 }, { unique: true });
PracticeRatingSchema.index({ to: 1, createdAt: -1 });
PracticeRatingSchema.index({ from: 1 });

export const PracticeGroup = (mongoose.models.PracticeGroup as Model<IPracticeGroup>) || mongoose.model<IPracticeGroup>('PracticeGroup', PracticeGroupSchema);
export const PracticeRating = (mongoose.models.PracticeRating as Model<IPracticeRating>) || mongoose.model<IPracticeRating>('PracticeRating', PracticeRatingSchema);
