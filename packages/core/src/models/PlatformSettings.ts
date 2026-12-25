import mongoose, { Schema, type Model } from 'mongoose';

/** What the people who run the platform decide for all of it. One document. */
export interface IPlatformSettings {
  key: 'platform';
  /** Whether colleges share one feed, unless a college is set otherwise. */
  feedOpen: boolean;
}

const PlatformSettingsSchema = new Schema<IPlatformSettings>(
  { key: { type: String, enum: ['platform'], default: 'platform', unique: true }, feedOpen: { type: Boolean, default: true } },
  { timestamps: true }
);

const PlatformSettings =
  (mongoose.models.PlatformSettings as Model<IPlatformSettings>) || mongoose.model<IPlatformSettings>('PlatformSettings', PlatformSettingsSchema);

export default PlatformSettings;
