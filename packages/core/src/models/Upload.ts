import mongoose, { Schema, type Model, type Types } from 'mongoose';
import { UPLOAD_KINDS, type UploadKind } from '../uploads/kinds';

/** A file sent straight from someone's browser to the file store. `pending` until we have seen for ourselves that it arrived. */
export interface IUpload {
  _id: Types.ObjectId;
  campus: string;
  user: Types.ObjectId;
  kind: UploadKind;
  /** Where it is in the file store. Ours to choose, never the browser's. */
  key: string;
  name: string;
  status: 'pending' | 'ready';
  /** What was set aside for it while pending, and its real size after. */
  bytes: number;
  format: string;
  width: number;
  height: number;
  /** Set once something points at it. Anything unused after a day is deleted. */
  usedAt?: Date;
  createdAt: Date;
}
const UploadSchema = new Schema<IUpload>(
  {
    campus: { type: String, required: true, maxlength: 120 },
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    kind: { type: String, enum: Object.keys(UPLOAD_KINDS), required: true },
    key: { type: String, required: true, unique: true, maxlength: 200 },
    name: { type: String, default: '', maxlength: 200 },
    status: { type: String, enum: ['pending', 'ready'], default: 'pending' },
    bytes: { type: Number, required: true, min: 0 },
    format: { type: String, default: '', maxlength: 20 },
    width: { type: Number, default: 0 },
    height: { type: Number, default: 0 },
    usedAt: { type: Date },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
UploadSchema.index({ usedAt: 1, createdAt: 1 });
UploadSchema.index({ user: 1 });

const Upload = (mongoose.models.Upload as Model<IUpload>) || mongoose.model<IUpload>('Upload', UploadSchema);
export default Upload;
