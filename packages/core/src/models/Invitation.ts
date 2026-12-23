import mongoose, { Schema, type Model, type Types } from 'mongoose';
import { USER_ROLES, type UserRole } from '../constants';

/** An offer to join a college, sent to one email address. Only a hash of the link is stored. */
export interface IInvitation {
  _id: Types.ObjectId;
  email: string;
  campus: string;
  role: UserRole;
  tokenHash: string;
  expiresAt: Date;
  acceptedAt?: Date;
  /** Whether the link went to the address itself, which is what proves it belongs to whoever follows it. */
  delivered: boolean;
  invitedBy: Types.ObjectId;
  createdAt: Date;
}

const InvitationSchema = new Schema<IInvitation>(
  {
    email: { type: String, required: true, lowercase: true, trim: true, maxlength: 200 },
    campus: { type: String, required: true, maxlength: 120 },
    role: { type: String, enum: USER_ROLES, required: true },
    tokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true },
    acceptedAt: { type: Date },
    delivered: { type: Boolean, default: false },
    invitedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
InvitationSchema.index({ campus: 1, createdAt: -1 });
// Kept for a while after it lapses, so an admin can see it was never used.
InvitationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60 });

const Invitation =
  (mongoose.models.Invitation as Model<IInvitation>) || mongoose.model<IInvitation>('Invitation', InvitationSchema);
export default Invitation;
