import mongoose, { Schema, type Model, type Types } from 'mongoose';

export const PLAN_KINDS = ['yearly', 'lifetime'] as const;
export type PlanKind = (typeof PLAN_KINDS)[number];

/** A membership of the alumni association that people can take out. */
export interface IDuesPlan {
  _id: Types.ObjectId;
  campus: string;
  name: string;
  kind: PlanKind;
  about: string;
  /** In paise, tax included. */
  price: number;
  gstRate: number;
  archivedAt?: Date;
  createdAt: Date;
}
const DuesPlanSchema = new Schema<IDuesPlan>(
  {
    campus: { type: String, required: true, maxlength: 120 },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    kind: { type: String, enum: PLAN_KINDS, required: true },
    about: { type: String, default: '', trim: true, maxlength: 400 },
    price: { type: Number, required: true, min: 0, max: 100_000_000, validate: Number.isInteger },
    gstRate: { type: Number, default: 0, min: 0, max: 100 },
    archivedAt: { type: Date },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
DuesPlanSchema.index({ campus: 1, archivedAt: 1 });

/** One stretch of membership: a year paid for, or everything from a date on. */
export interface DuesTerm {
  _id: Types.ObjectId;
  plan?: Types.ObjectId;
  planName: string;
  from: Date;
  /** Absent for life. */
  to?: Date;
  payment?: Types.ObjectId;
  /** Given by staff: someone who paid by cheque, or an honorary member. */
  givenBy?: Types.ObjectId;
  note: string;
}

export interface IDuesMember {
  _id: Types.ObjectId;
  campus: string;
  user: Types.ObjectId;
  /** On the card. Runs up from 1 at each college. */
  n: number;
  terms: DuesTerm[];
  /** Copies of what the terms add up to, for looking people up. */
  lifetime: boolean;
  endsAt?: Date;
  /** Goes up when they ask for a new card, which ends the old one. */
  cardVersion: number;
  createdAt: Date;
  updatedAt: Date;
}
const DuesMemberSchema = new Schema<IDuesMember>(
  {
    campus: { type: String, required: true, maxlength: 120 },
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    n: { type: Number, required: true, min: 1 },
    terms: [
      {
        plan: { type: Schema.Types.ObjectId, ref: 'DuesPlan' },
        planName: { type: String, required: true, maxlength: 60 },
        from: { type: Date, required: true },
        to: { type: Date },
        payment: { type: Schema.Types.ObjectId, ref: 'Payment' },
        givenBy: { type: Schema.Types.ObjectId, ref: 'User' },
        note: { type: String, default: '', maxlength: 200 },
      },
    ],
    lifetime: { type: Boolean, default: false },
    endsAt: { type: Date },
    cardVersion: { type: Number, default: 1 },
  },
  { timestamps: true }
);
DuesMemberSchema.index({ campus: 1, user: 1 }, { unique: true });
DuesMemberSchema.index({ campus: 1, n: 1 }, { unique: true });
DuesMemberSchema.index({ campus: 1, lifetime: 1, endsAt: 1 });
DuesMemberSchema.index({ endsAt: 1 });
DuesMemberSchema.index({ user: 1 });

export const DuesPlan = (mongoose.models.DuesPlan as Model<IDuesPlan>) || mongoose.model<IDuesPlan>('DuesPlan', DuesPlanSchema);
export const DuesMember = (mongoose.models.DuesMember as Model<IDuesMember>) || mongoose.model<IDuesMember>('DuesMember', DuesMemberSchema);
