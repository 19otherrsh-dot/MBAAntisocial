import mongoose, { Schema, type Model, type Types } from 'mongoose';
import type { AppId } from './Institute';

/** How the platform charges. One document, filled in on screen: no price or bank account is ever written in code. */
export interface IPlatformBilling {
  key: 'platform';
  /** Colleges are asked to pay from this moment on. Unset, everything is free. */
  openedAt?: Date;
  gstRate: number;
  /** Days after a trial or a plan ends before anything is held back. */
  graceDays: number;
  /** Days a college has to make a bank transfer it has asked to make. */
  payWithinDays: number;
  bank: { name: string; account: string; ifsc: string; bank: string };
  /** Where a college writes about its bill. */
  contact: string;
}
const PlatformBillingSchema = new Schema<IPlatformBilling>({
  key: { type: String, enum: ['platform'], default: 'platform', unique: true },
  openedAt: { type: Date },
  gstRate: { type: Number, default: 18, min: 0, max: 100 },
  graceDays: { type: Number, default: 15, min: 0, max: 90 },
  payWithinDays: { type: Number, default: 30, min: 1, max: 120 },
  bank: { name: { type: String, default: '', maxlength: 120 }, account: { type: String, default: '', maxlength: 34 }, ifsc: { type: String, default: '', maxlength: 11 }, bank: { type: String, default: '', maxlength: 120 } },
  contact: { type: String, default: '', maxlength: 200 },
});

/** Something a college can buy: a year of these apps, within these limits. Never edited, because colleges hold what they bought. */
export interface IOffering {
  _id: Types.ObjectId;
  name: string;
  about: string;
  /** Which limits it carries: an entry in `PLANS`. */
  plan: string;
  apps: Record<AppId, boolean>;
  /** For a year, in paise, before tax. */
  price: number;
  /** A price agreed with one college, which only it sees. */
  college?: string;
  archivedAt?: Date;
  createdAt: Date;
}
const apps = { student: { type: Boolean, default: false }, alumni: { type: Boolean, default: false } };
const OfferingSchema = new Schema<IOffering>(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    about: { type: String, default: '', trim: true, maxlength: 400 },
    plan: { type: String, required: true, maxlength: 40 },
    apps,
    price: { type: Number, required: true, min: 100, validate: Number.isInteger },
    college: { type: String, maxlength: 120 },
    archivedAt: { type: Date },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
OfferingSchema.index({ archivedAt: 1, price: 1 });

/** One year paid for. */
export interface PlanTerm {
  _id: Types.ObjectId;
  name: string;
  plan: string;
  apps: Record<AppId, boolean>;
  from: Date;
  to: Date;
  payment: Types.ObjectId;
}
/** What a college has bought, and who its invoices are made out to. */
export interface ICollegePlan {
  _id: Types.ObjectId;
  campus: string;
  terms: PlanTerm[];
  /** A copy of when the last one ends. */
  endsAt?: Date;
  billTo: { name: string; address: string; gstin: string; state: string };
  updatedAt: Date;
}
const CollegePlanSchema = new Schema<ICollegePlan>(
  {
    campus: { type: String, required: true, unique: true, maxlength: 120 },
    terms: [{ name: { type: String, required: true, maxlength: 60 }, plan: { type: String, required: true, maxlength: 40 }, apps, from: { type: Date, required: true }, to: { type: Date, required: true }, payment: { type: Schema.Types.ObjectId, ref: 'Payment', required: true } }],
    endsAt: { type: Date },
    billTo: { name: { type: String, default: '', maxlength: 160 }, address: { type: String, default: '', maxlength: 400 }, gstin: { type: String, default: '', maxlength: 15 }, state: { type: String, default: '', maxlength: 2 } },
  },
  { timestamps: true }
);

export const PlatformBilling = (mongoose.models.PlatformBilling as Model<IPlatformBilling>) || mongoose.model<IPlatformBilling>('PlatformBilling', PlatformBillingSchema);
export const Offering = (mongoose.models.Offering as Model<IOffering>) || mongoose.model<IOffering>('Offering', OfferingSchema);
export const CollegePlan = (mongoose.models.CollegePlan as Model<ICollegePlan>) || mongoose.model<ICollegePlan>('CollegePlan', CollegePlanSchema);
