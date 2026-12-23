import mongoose, { Schema, type Model } from 'mongoose';

/**
 * How much of one allowance has been used in one window, e.g. "this person,
 * today". Counted here rather than in the rate limiter because it guards a
 * bill: it has to be right across server instances and survive a restart.
 */
export interface IAiQuotaCounter {
  key: string;
  used: number;
  expiresAt: Date;
}

const AiQuotaCounterSchema = new Schema<IAiQuotaCounter>({
  key: { type: String, required: true, unique: true, maxlength: 200 },
  used: { type: Number, default: 0, min: 0 },
  expiresAt: { type: Date, required: true },
});

// Finished windows clean themselves up.
AiQuotaCounterSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const AiQuotaCounter =
  (mongoose.models.AiQuotaCounter as Model<IAiQuotaCounter>) ||
  mongoose.model<IAiQuotaCounter>('AiQuotaCounter', AiQuotaCounterSchema);

export default AiQuotaCounter;
