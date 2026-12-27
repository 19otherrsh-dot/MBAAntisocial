import mongoose, { Schema, type Model, type Types } from 'mongoose';

/**
 * Someone who says they graduated from here and is not on the list, or could
 * not be matched to it. There is no account until it is approved, except for
 * people who already had one.
 */
export interface IJoinRequest {
  _id: Types.ObjectId;
  campus: string;
  user?: Types.ObjectId;
  name: string;
  email: string;
  /** When they proved the address is theirs. Until then only staff may approve, and nobody is asked to vouch. */
  emailConfirmedAt?: Date;
  gradYear: number;
  programme: string;
  rollNumber: string;
  note: string;
  /** A line on the college's list that looks like them. */
  record?: Types.ObjectId;
  status: 'waiting' | 'approved' | 'declined';
  vouches: Array<{ by: Types.ObjectId; at: Date }>;
  /** Batchmates who said they do not know this person. Shown to staff. */
  doubts: Types.ObjectId[];
  decidedBy?: Types.ObjectId;
  decidedAt?: Date;
  createdAt: Date;
}

const JoinRequestSchema = new Schema<IJoinRequest>(
  {
    campus: { type: String, required: true, maxlength: 120 },
    user: { type: Schema.Types.ObjectId, ref: 'User' },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, lowercase: true, trim: true, maxlength: 200 },
    emailConfirmedAt: { type: Date },
    gradYear: { type: Number, required: true, min: 1900, max: 2100 },
    programme: { type: String, default: '', trim: true, maxlength: 120 },
    rollNumber: { type: String, default: '', trim: true, maxlength: 60 },
    note: { type: String, default: '', trim: true, maxlength: 300 },
    record: { type: Schema.Types.ObjectId, ref: 'AlumniRecord' },
    status: { type: String, enum: ['waiting', 'approved', 'declined'], default: 'waiting' },
    vouches: [{ _id: false, by: { type: Schema.Types.ObjectId, ref: 'User', required: true }, at: { type: Date, default: Date.now } }],
    doubts: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    decidedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    decidedAt: { type: Date },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
// One open request per address per college; asking again updates it.
JoinRequestSchema.index({ campus: 1, email: 1 }, { unique: true, partialFilterExpression: { status: 'waiting' } });
JoinRequestSchema.index({ campus: 1, status: 1, gradYear: 1, createdAt: 1 });
JoinRequestSchema.index({ user: 1 });
JoinRequestSchema.index({ email: 1 });
// Decided or abandoned, it has served its purpose.
JoinRequestSchema.index({ createdAt: 1 }, { expireAfterSeconds: 365 * 24 * 60 * 60 });

const JoinRequest =
  (mongoose.models.JoinRequest as Model<IJoinRequest>) || mongoose.model<IJoinRequest>('JoinRequest', JoinRequestSchema);
export default JoinRequest;
