import mongoose, { Schema, type Model, type Types } from 'mongoose';
import { REPORT_REASONS, type ReportReason } from '../constants';

export const REPORT_TARGET_TYPES = ['post', 'comment', 'resource', 'user', 'whisper', 'practice', 'practice_note', 'deck', 'split', 'ai'] as const;
export type ReportTarget = (typeof REPORT_TARGET_TYPES)[number];

/** What a moderator can decide. */
export const RESOLUTIONS = ['hide_content', 'suspend_user', 'dismiss'] as const;
export type Resolution = (typeof RESOLUTIONS)[number];

/**
 * A user-filed report against content.
 *
 * §11 makes moderation tooling a precondition for shipping anything anonymous;
 * this collection plus the `hiddenAt` fields on Post and Resource are that
 * precondition, present from the first release rather than bolted on later.
 */
export interface IReport {
  _id: Types.ObjectId;
  reporter: Types.ObjectId;
  campus: string;

  targetType: ReportTarget;
  target: Types.ObjectId;
  /** Set when the target is a comment nested inside a post. */
  parent?: Types.ObjectId;

  reason: ReportReason;
  detail: string;
  /** The thing itself, for what is kept nowhere else: an answer from the AI. */
  excerpt?: string;

  status: 'open' | 'actioned' | 'dismissed';
  resolvedBy?: Types.ObjectId;
  resolvedAt?: Date;
  resolutionNote: string;
  decision?: Resolution;
  /** Closed by the decision on another report about the same thing. */
  settledWith?: Types.ObjectId;
  /** When what was hidden was put back. */
  undoneAt?: Date;
  undoneBy?: Types.ObjectId;

  createdAt: Date;
  updatedAt: Date;
}

type ReportModel = Model<IReport>;

const ReportSchema = new Schema<IReport, ReportModel>(
  {
    reporter: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    campus: { type: String, required: true },

    targetType: { type: String, enum: REPORT_TARGET_TYPES, required: true },
    target: { type: Schema.Types.ObjectId, required: true },
    parent: { type: Schema.Types.ObjectId },

    reason: { type: String, enum: REPORT_REASONS, required: true },
    detail: { type: String, default: '', maxlength: 1000 },
    excerpt: { type: String, maxlength: 4000 },

    status: { type: String, enum: ['open', 'actioned', 'dismissed'], default: 'open' },
    resolvedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    resolvedAt: { type: Date },
    resolutionNote: { type: String, default: '', maxlength: 1000 },
    decision: { type: String, enum: RESOLUTIONS },
    settledWith: { type: Schema.Types.ObjectId },
    undoneAt: { type: Date },
    undoneBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

// Moderator queue.
ReportSchema.index({ campus: 1, status: 1, createdAt: -1 });
// What has been decided, the latest first.
ReportSchema.index({ campus: 1, resolvedAt: -1 }, { partialFilterExpression: { resolvedAt: { $exists: true } } });
// Everything said about one thing.
ReportSchema.index({ target: 1, status: 1 });
// One report per user per target — re-filing should not inflate the queue.
ReportSchema.index({ reporter: 1, target: 1 }, { unique: true });

const Report =
  (mongoose.models.Report as ReportModel) ||
  mongoose.model<IReport, ReportModel>('Report', ReportSchema);

export default Report;
