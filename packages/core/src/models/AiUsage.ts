import mongoose, { Schema, type Model, type Types } from 'mongoose';

export const AI_FEATURES = ['interview', 'debrief', 'roast', 'cv_advice'] as const;
export type AiFeature = (typeof AI_FEATURES)[number];

/**
 * AI use per person, feature, and month. Counts only: nothing anyone typed is
 * kept. Admins see campus totals, never a row.
 */
export interface IAiUsage {
  user: Types.ObjectId;
  campus: string;
  /** "2026-12", in the campus time zone. */
  month: string;
  feature: AiFeature;
  calls: number;
  inputTokens: number;
  outputTokens: number;
}

const AiUsageSchema = new Schema<IAiUsage>({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  campus: { type: String, required: true },
  month: { type: String, required: true, maxlength: 7 },
  feature: { type: String, enum: AI_FEATURES, required: true },
  calls: { type: Number, default: 0, min: 0 },
  inputTokens: { type: Number, default: 0, min: 0 },
  outputTokens: { type: Number, default: 0, min: 0 },
});

AiUsageSchema.index({ user: 1, month: 1, feature: 1 }, { unique: true });
AiUsageSchema.index({ campus: 1, month: 1 });

const AiUsage =
  (mongoose.models.AiUsage as Model<IAiUsage>) || mongoose.model<IAiUsage>('AiUsage', AiUsageSchema);

export default AiUsage;
