import mongoose, { Schema, type Model, type Types } from 'mongoose';
import { PROGRAMME_STATUSES, type ProgrammeStatus } from '../mentoring/states';

export interface Goal {
  _id: Types.ObjectId;
  text: string;
  doneAt?: Date;
}
export interface CheckIn {
  _id: Types.ObjectId;
  /** How it is going, from the student. */
  note: string;
  at: Date;
  /** What the mentor said back. */
  reply: string;
  repliedAt?: Date;
}
export interface ProgrammeReview {
  score: number;
  comment: string;
  at: Date;
}

/** One student and one mentor, for a few months. */
export interface IMentoringProgramme {
  _id: Types.ObjectId;
  campus: string;
  mentor: Types.ObjectId;
  student: Types.ObjectId;
  status: ProgrammeStatus;
  /** Set while it is requested or under way, so there is never a second one between the same two. */
  live?: true;
  months: number;
  message: string;
  goals: Goal[];
  checkIns: CheckIn[];
  countedIn?: string;
  startedAt?: Date;
  /** When it is meant to finish. */
  dueAt?: Date;
  endedAt?: Date;
  /** What each made of it, once it is over. */
  reviews: { mentor?: ProgrammeReview; student?: ProgrammeReview };
  createdAt: Date;
  updatedAt: Date;
}

const review = { type: new Schema({ score: { type: Number, min: 1, max: 5 }, comment: { type: String, maxlength: 2000 }, at: Date }, { _id: false }) };

const MentoringProgrammeSchema = new Schema<IMentoringProgramme>(
  {
    campus: { type: String, required: true, maxlength: 120 },
    mentor: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    student: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    status: { type: String, enum: PROGRAMME_STATUSES, default: 'requested' },
    live: { type: Boolean },
    months: { type: Number, required: true, min: 1, max: 12 },
    message: { type: String, required: true, maxlength: 1000 },
    goals: [{ text: { type: String, required: true, trim: true, maxlength: 200 }, doneAt: Date }],
    checkIns: [{ note: { type: String, required: true, maxlength: 1500 }, at: { type: Date, default: Date.now }, reply: { type: String, default: '', maxlength: 1500 }, repliedAt: Date }],
    countedIn: { type: String, maxlength: 7 },
    startedAt: Date,
    dueAt: Date,
    endedAt: Date,
    reviews: { mentor: review, student: review },
  },
  { timestamps: true }
);
MentoringProgrammeSchema.index({ mentor: 1, student: 1 }, { unique: true, partialFilterExpression: { live: true } });
MentoringProgrammeSchema.index({ mentor: 1, createdAt: -1 });
MentoringProgrammeSchema.index({ student: 1, createdAt: -1 });
MentoringProgrammeSchema.index({ campus: 1, status: 1 });
MentoringProgrammeSchema.index({ status: 1, createdAt: 1 });
MentoringProgrammeSchema.index({ status: 1, startedAt: 1 });

const MentoringProgramme =
  (mongoose.models.MentoringProgramme as Model<IMentoringProgramme>) || mongoose.model<IMentoringProgramme>('MentoringProgramme', MentoringProgrammeSchema);
export default MentoringProgramme;
