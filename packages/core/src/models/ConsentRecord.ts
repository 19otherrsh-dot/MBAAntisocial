import mongoose, { Schema, type Model, type Types } from 'mongoose';
import { PURPOSE_IDS, type Purpose } from '../alumni/purposes';
import { LANGUAGE_IDS, WRITTEN_IN, type Language } from '../i18n/languages';

/** One yes or no, with the wording it was given to. Added to, never edited. */
export interface IConsentRecord {
  _id: Types.ObjectId;
  user: Types.ObjectId;
  campus: string;
  purpose: Purpose;
  /** Which version of the wording they saw. */
  version: string;
  /** Which language they read it in, since the words are not the same words. */
  language: Language;
  granted: boolean;
  source: 'join' | 'settings' | 'unsubscribe';
  createdAt: Date;
}

const ConsentRecordSchema = new Schema<IConsentRecord>(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    campus: { type: String, required: true, maxlength: 120 },
    purpose: { type: String, enum: PURPOSE_IDS, required: true },
    version: { type: String, required: true, maxlength: 20 },
    language: { type: String, enum: LANGUAGE_IDS, default: WRITTEN_IN },
    granted: { type: Boolean, required: true },
    source: { type: String, enum: ['join', 'settings', 'unsubscribe'], required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
ConsentRecordSchema.index({ user: 1, campus: 1, createdAt: -1 });
for (const op of ['updateOne', 'updateMany', 'findOneAndUpdate', 'replaceOne'] as const) {
  ConsentRecordSchema.pre(op, function refuse() {
    throw new Error('Consent records are append-only.');
  });
}

const ConsentRecord =
  (mongoose.models.ConsentRecord as Model<IConsentRecord>) || mongoose.model<IConsentRecord>('ConsentRecord', ConsentRecordSchema);
export default ConsentRecord;
