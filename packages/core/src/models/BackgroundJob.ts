import mongoose, { Schema, type Model, type Types } from 'mongoose';

export const JOB_STATUSES = ['queued', 'running', 'done', 'failed'] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

/** Work done outside a web request. See `jobs/queue`. */
export interface IBackgroundJob {
  _id: Types.ObjectId;
  type: string;
  payload: unknown;
  campus?: string;
  status: JobStatus;
  runAt: Date;
  /** Tries since it last got anywhere. */
  attempts: number;
  lockId?: string;
  lockedUntil?: Date;
  /** Where to pick up from. */
  cursor?: unknown;
  processed: number;
  result?: unknown;
  error: string;
  /** Two jobs with the same key are one job. */
  dedupeKey?: string;
  finishedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const BackgroundJobSchema = new Schema<IBackgroundJob>(
  {
    type: { type: String, required: true, maxlength: 60 },
    payload: { type: Schema.Types.Mixed, default: {} },
    campus: { type: String, maxlength: 120 },
    status: { type: String, enum: JOB_STATUSES, default: 'queued' },
    runAt: { type: Date, default: Date.now },
    attempts: { type: Number, default: 0 },
    lockId: { type: String },
    lockedUntil: { type: Date },
    cursor: { type: Schema.Types.Mixed },
    processed: { type: Number, default: 0 },
    result: { type: Schema.Types.Mixed },
    error: { type: String, default: '', maxlength: 500 },
    dedupeKey: { type: String, maxlength: 200 },
    finishedAt: { type: Date },
  },
  { timestamps: true, minimize: false }
);
BackgroundJobSchema.index({ status: 1, runAt: 1 });
BackgroundJobSchema.index({ dedupeKey: 1 }, { unique: true, partialFilterExpression: { dedupeKey: { $exists: true } } });
BackgroundJobSchema.index({ finishedAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });

const BackgroundJob =
  (mongoose.models.BackgroundJob as Model<IBackgroundJob>) || mongoose.model<IBackgroundJob>('BackgroundJob', BackgroundJobSchema);
export default BackgroundJob;
