import mongoose, { Schema, type Model, type Types } from 'mongoose';

/** One browser on one device that agreed to receive notifications. */
export interface IPushSubscription {
  _id: Types.ObjectId;
  user: Types.ObjectId;
  /** The browser vendor's address for this device. Secret: it is a capability to notify. */
  endpoint: string;
  p256dh: string;
  auth: string;
  /** "Chrome on Android", for the list in the profile. */
  label: string;
  createdAt: Date;
}

const PushSubscriptionSchema = new Schema<IPushSubscription>(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // Unique across everyone: a device belongs to whoever signed in on it last.
    endpoint: { type: String, required: true, unique: true, maxlength: 1000 },
    p256dh: { type: String, required: true, maxlength: 200 },
    auth: { type: String, required: true, maxlength: 100 },
    label: { type: String, default: '', maxlength: 80 },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

const PushSubscription =
  (mongoose.models.PushSubscription as Model<IPushSubscription>) ||
  mongoose.model<IPushSubscription>('PushSubscription', PushSubscriptionSchema);

export default PushSubscription;
