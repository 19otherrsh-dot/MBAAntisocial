import mongoose, { Document, Schema, Model, Types } from 'mongoose';
import { companyKeyOf } from '@/lib/company';

export type ContactStatus = 'cold' | 'warm' | 'advocate';

export interface IContact {
  owner: Types.ObjectId;
  campus: string;
  name: string;
  company: string;
  companyKey: string;
  role: string;
  status: ContactStatus;
  lastContactedAt: Date;
  notes: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface IContactDocument extends IContact, Document {}

const ContactSchema = new Schema<IContactDocument>(
  {
    owner: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    campus: { type: String, required: true, index: true },
    name: { type: String, required: true, maxlength: 100 },
    company: { type: String, required: true, maxlength: 100 },
    // Empty when a name has no letters to key on; such a contact is still valid.
    companyKey: { type: String, default: '' },
    role: { type: String, required: true, maxlength: 100 },
    status: { type: String, enum: ['cold', 'warm', 'advocate'], default: 'cold' },
    lastContactedAt: { type: Date, default: Date.now },
    notes: { type: String, maxlength: 2000, default: '' },
  },
  { timestamps: true }
);

ContactSchema.pre('validate', function normaliseCompany() {
  if (this.isModified('company')) this.companyKey = companyKeyOf(this.company);
});

ContactSchema.index({ owner: 1, companyKey: 1 });

const Contact: Model<IContactDocument> =
  mongoose.models.Contact || mongoose.model<IContactDocument>('Contact', ContactSchema);

export default Contact;
