import mongoose, { Schema, type Model } from 'mongoose';

/** How often someone has done one thing in one stretch of time. Who it was is not in it, only a fingerprint. */
export interface IRateWindow {
  _id: string;
  count: number;
  expiresAt: Date;
}

const RateWindowSchema = new Schema<IRateWindow>({
  _id: { type: String, required: true },
  count: { type: Number, default: 0 },
  expiresAt: { type: Date, required: true },
}, { versionKey: false });

// Finished windows clean themselves up.
RateWindowSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const RateWindow = (mongoose.models.RateWindow as Model<IRateWindow>) || mongoose.model<IRateWindow>('RateWindow', RateWindowSchema);
export default RateWindow;
