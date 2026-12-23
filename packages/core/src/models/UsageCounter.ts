import mongoose, { Schema, type Model } from 'mongoose';

/** How much of something a college has used in a period: a month ("2026-12") or "all". */
export interface IUsageCounter {
  campus: string;
  metric: string;
  period: string;
  used: number;
}

const UsageCounterSchema = new Schema<IUsageCounter>(
  {
    campus: { type: String, required: true, maxlength: 120 },
    metric: { type: String, required: true, maxlength: 40 },
    period: { type: String, required: true, maxlength: 10 },
    used: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);
UsageCounterSchema.index({ campus: 1, metric: 1, period: 1 }, { unique: true });

const UsageCounter =
  (mongoose.models.UsageCounter as Model<IUsageCounter>) || mongoose.model<IUsageCounter>('UsageCounter', UsageCounterSchema);
export default UsageCounter;
