import mongoose, { Schema, type Model, type Types } from 'mongoose';

/**
 * How ready a college's students were on one day, as staff may see it: shares
 * of groups, already made safe. Worked out once a day, so watching a figure
 * move just after someone does something tells nobody anything.
 */
export interface IReadinessSnapshot {
  _id: Types.ObjectId;
  campus: string;
  /** "2026-12-24", by the campus calendar. */
  day: string;
  report: unknown;
  createdAt: Date;
}
const ReadinessSnapshotSchema = new Schema<IReadinessSnapshot>(
  { campus: { type: String, required: true, maxlength: 120 }, day: { type: String, required: true, maxlength: 10 }, report: { type: Schema.Types.Mixed, required: true } },
  { timestamps: { createdAt: true, updatedAt: false }, minimize: false }
);
ReadinessSnapshotSchema.index({ campus: 1, day: 1 }, { unique: true });
// Two seasons, to compare one with the last.
ReadinessSnapshotSchema.index({ createdAt: 1 }, { expireAfterSeconds: 760 * 24 * 60 * 60 });

const ReadinessSnapshot = (mongoose.models.ReadinessSnapshot as Model<IReadinessSnapshot>) || mongoose.model<IReadinessSnapshot>('ReadinessSnapshot', ReadinessSnapshotSchema);
export default ReadinessSnapshot;
