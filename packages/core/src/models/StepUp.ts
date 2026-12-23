import mongoose, { Schema, type Model, type Types } from 'mongoose';

/**
 * A session that has passed two-step verification recently.
 *
 * Kept on the server, keyed by the session's own id, rather than as a flag in
 * the session token: the token is written by whatever the browser holds, and a
 * grant must be something only this server can create. It expires on its own
 * (TTL index) and is deleted when the person signs out everywhere.
 */
export interface IStepUp {
  _id: Types.ObjectId;
  user: Types.ObjectId;
  /** The session id carried in the token (`sid`). */
  sid: string;
  expiresAt: Date;
}

const stepUpSchema = new Schema<IStepUp>(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    sid: { type: String, required: true, maxlength: 64 },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }
);

stepUpSchema.index({ user: 1, sid: 1 });
stepUpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const StepUp: Model<IStepUp> =
  (mongoose.models.StepUp as Model<IStepUp>) ?? mongoose.model<IStepUp>('StepUp', stepUpSchema);

export default StepUp;
