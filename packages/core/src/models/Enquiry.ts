import mongoose, { Schema, type Model, type Types } from 'mongoose';
import { COLLEGE_SIZES, ENQUIRY_ROLES, ENQUIRY_STATES, ENQUIRY_WANTS, type EnquiryState } from '../enquiries/form';

/** A college that asked about the platform, and how far the talk has got. The person need not have an account. */
export interface IEnquiry {
  _id: Types.ObjectId;
  name: string;
  email: string;
  phone: string;
  college: string;
  role: keyof typeof ENQUIRY_ROLES;
  size: keyof typeof COLLEGE_SIZES;
  wants: keyof typeof ENQUIRY_WANTS;
  message: string;
  state: EnquiryState;
  /** For the platform team only. */
  note: string;
  /** Deletes itself then. Moved on each time something happens. */
  forgetAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const EnquirySchema = new Schema<IEnquiry>(
  {
    name: { type: String, required: true, maxlength: 80 },
    email: { type: String, required: true, maxlength: 160 },
    phone: { type: String, default: '', maxlength: 24 },
    college: { type: String, required: true, maxlength: 120 },
    role: { type: String, enum: Object.keys(ENQUIRY_ROLES), required: true },
    size: { type: String, enum: Object.keys(COLLEGE_SIZES), required: true },
    wants: { type: String, enum: Object.keys(ENQUIRY_WANTS), required: true },
    message: { type: String, default: '', maxlength: 1000 },
    state: { type: String, enum: Object.keys(ENQUIRY_STATES), default: 'new' },
    note: { type: String, default: '', maxlength: 1000 },
    forgetAt: { type: Date, required: true },
  },
  { timestamps: true }
);
EnquirySchema.index({ state: 1, createdAt: -1 });
EnquirySchema.index({ email: 1, state: 1 });
EnquirySchema.index({ forgetAt: 1 }, { expireAfterSeconds: 0 });

export default (mongoose.models.Enquiry as Model<IEnquiry>) ?? mongoose.model<IEnquiry>('Enquiry', EnquirySchema);
