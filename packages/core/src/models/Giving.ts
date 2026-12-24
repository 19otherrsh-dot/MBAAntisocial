import mongoose, { Schema, type Model, type Types } from 'mongoose';
import { DONOR_IDS, GIFT_MODES, GIFT_TYPES, type DonorIdType, type GiftMode, type GiftType } from '../giving/law';
import { FUNDS, type Fund } from './Payment';
import { RHYTHMS, type Rhythm } from '../payments/provider';

const paise = { type: Number, required: true, min: 100, validate: Number.isInteger } as const;
const campus = { type: String, required: true, maxlength: 120 } as const;

/** What a college needs before it can take donations. Its accountant knows all of it. */
export interface IGivingProfile {
  _id: Types.ObjectId;
  campus: string;
  /** The college's own PAN, printed on every receipt. */
  pan: string;
  /** Its approval number for giving donors a tax deduction. Empty when it has none. */
  approval: string;
  approvedUntil?: Date;
  /** Its registration for foreign gifts. */
  fcra: string;
  /** Anything else the accountant wants on receipts. */
  extra: string;
  /** Lets donors have their bank send the same gift by itself. The payment account has to allow it. */
  auto: boolean;
  /** Who confirmed that an accountant had looked at a sample receipt, and when. */
  checked?: { by: Types.ObjectId; name: string; accountant: string; at: Date };
}
const GivingProfileSchema = new Schema<IGivingProfile>({
  campus: { ...campus, unique: true },
  pan: { type: String, default: '', maxlength: 10 },
  approval: { type: String, default: '', maxlength: 100 },
  approvedUntil: { type: Date },
  fcra: { type: String, default: '', maxlength: 40 },
  extra: { type: String, default: '', maxlength: 300 },
  auto: { type: Boolean, default: false },
  checked: { type: new Schema({ by: { type: Schema.Types.ObjectId, ref: 'User' }, name: { type: String, maxlength: 80 }, accountant: { type: String, maxlength: 120 }, at: { type: Date } }, { _id: false }) },
});

export const APPEAL_STATES = ['draft', 'open', 'closed'] as const;
export type AppealState = (typeof APPEAL_STATES)[number];
/** Something a college is raising money for. */
export interface IAppeal {
  _id: Types.ObjectId;
  campus: string;
  title: string;
  about: string;
  /** In paise. 0 for an appeal with no target. */
  goal: number;
  suggested: number[];
  giftType: GiftType;
  endsAt?: Date;
  /** Batches see how they compare. */
  contest: boolean;
  /** Names of those who agree are shown. */
  wall: boolean;
  /** Also open to people who are not Indian citizens. */
  foreign: boolean;
  state: AppealState;
  openedAt?: Date;
  createdAt: Date;
}
const AppealSchema = new Schema<IAppeal>(
  {
    campus,
    title: { type: String, required: true, trim: true, maxlength: 100 },
    about: { type: String, default: '', trim: true, maxlength: 4000 },
    goal: { type: Number, default: 0, min: 0, validate: Number.isInteger },
    suggested: [{ type: Number, min: 100 }],
    giftType: { type: String, enum: GIFT_TYPES, default: 'general' },
    endsAt: { type: Date },
    contest: { type: Boolean, default: false },
    wall: { type: Boolean, default: true },
    foreign: { type: Boolean, default: false },
    state: { type: String, enum: APPEAL_STATES, default: 'draft' },
    openedAt: { type: Date },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
AppealSchema.index({ campus: 1, state: 1, createdAt: -1 });

/** Who a gift is from, as the college's accounts need it. Copied onto each gift, because that is what was true when it was given. */
export interface Donor {
  name: string;
  email: string;
  /** Decides which account it may go into. An Indian citizen living abroad is still one. */
  citizen: boolean;
  address: string;
  city: string;
  state: string;
  country: string;
  pin: string;
  idType?: DonorIdType;
  /** Sealed, and never fetched unless asked for by name. */
  idSealed?: string;
  /** The last four characters, to recognise it by. */
  idTail: string;
}
const DonorSchema = new Schema<Donor>(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, default: '', lowercase: true, trim: true, maxlength: 200 },
    citizen: { type: Boolean, required: true },
    address: { type: String, default: '', trim: true, maxlength: 200 },
    city: { type: String, default: '', trim: true, maxlength: 80 },
    state: { type: String, default: '', trim: true, maxlength: 80 },
    country: { type: String, default: 'India', trim: true, maxlength: 80 },
    pin: { type: String, default: '', trim: true, maxlength: 12 },
    idType: { type: String, enum: DONOR_IDS },
    idSealed: { type: String, select: false },
    idTail: { type: String, default: '', maxlength: 4 },
  },
  { _id: false }
);

export const SHOWN_AS = ['named', 'hidden'] as const;
export type ShownAs = (typeof SHOWN_AS)[number];
export const GIFT_STATUSES = ['waiting', 'given', 'returned'] as const;

export interface IGift {
  _id: Types.ObjectId;
  campus: string;
  appeal: Types.ObjectId;
  /** Gone once they delete their account, and never there for gifts written down by staff. */
  user?: Types.ObjectId;
  /** Counts people rather than gifts, with or without an account. */
  donorKey: string;
  payment?: Types.ObjectId;
  pledge?: Types.ObjectId;
  /** For one written down by staff: the form it came from, which is only good for one. */
  once?: string;
  amount: number;
  fund: Fund;
  giftType: GiftType;
  mode: GiftMode;
  shown: ShownAs;
  gradYear?: number;
  donor: Donor;
  status: (typeof GIFT_STATUSES)[number];
  givenAt?: Date;
  createdAt: Date;
}
const GiftSchema = new Schema<IGift>(
  {
    campus,
    appeal: { type: Schema.Types.ObjectId, ref: 'Appeal', required: true },
    user: { type: Schema.Types.ObjectId, ref: 'User' },
    donorKey: { type: String, required: true, maxlength: 220 },
    payment: { type: Schema.Types.ObjectId, ref: 'Payment' },
    pledge: { type: Schema.Types.ObjectId, ref: 'Pledge' },
    once: { type: String, maxlength: 200 },
    amount: paise,
    fund: { type: String, enum: FUNDS, default: 'main' },
    giftType: { type: String, enum: GIFT_TYPES, required: true },
    mode: { type: String, enum: GIFT_MODES, default: 'electronic' },
    shown: { type: String, enum: SHOWN_AS, required: true },
    gradYear: { type: Number },
    donor: { type: DonorSchema, required: true },
    status: { type: String, enum: GIFT_STATUSES, default: 'waiting' },
    givenAt: { type: Date },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
GiftSchema.index({ payment: 1 }, { unique: true, partialFilterExpression: { payment: { $exists: true } } });
GiftSchema.index({ once: 1 }, { unique: true, partialFilterExpression: { once: { $exists: true } } });
GiftSchema.index({ appeal: 1, status: 1, givenAt: -1 });
GiftSchema.index({ campus: 1, status: 1, givenAt: -1 });
GiftSchema.index({ user: 1, createdAt: -1 });
GiftSchema.index({ pledge: 1, status: 1 });

/** `waiting` until its first gift arrives, for someone giving at once; one for a later date starts `active`. */
export const PLEDGE_STATUSES = ['waiting', 'active', 'done', 'stopped'] as const;
/** A promise to give: once on a day to come, in parts, or for as long as they like. */
export interface IPledge {
  _id: Types.ObjectId;
  campus: string;
  appeal: Types.ObjectId;
  user: Types.ObjectId;
  /** Each time. */
  amount: number;
  every: Rhythm;
  /** Null for until they stop it. */
  times: number | null;
  startsOn: Date;
  /** Copies of what its gifts add up to. */
  given: number;
  nextOn?: Date;
  fund: Fund;
  giftType: GiftType;
  shown: ShownAs;
  gradYear?: number;
  donor: Donor;
  status: (typeof PLEDGE_STATUSES)[number];
  /** The provider's id for the standing instruction, when the bank does it. */
  mandate?: string;
  mandateStatus?: 'waiting' | 'running' | 'paused' | 'ended';
  createdAt: Date;
}
const PledgeSchema = new Schema<IPledge>(
  {
    campus,
    appeal: { type: Schema.Types.ObjectId, ref: 'Appeal', required: true },
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    amount: paise,
    every: { type: String, enum: RHYTHMS, required: true },
    times: { type: Number, default: null, min: 1, max: 120 },
    startsOn: { type: Date, required: true },
    given: { type: Number, default: 0 },
    nextOn: { type: Date },
    fund: { type: String, enum: FUNDS, default: 'main' },
    giftType: { type: String, enum: GIFT_TYPES, required: true },
    shown: { type: String, enum: SHOWN_AS, required: true },
    gradYear: { type: Number },
    donor: { type: DonorSchema, required: true },
    status: { type: String, enum: PLEDGE_STATUSES, required: true },
    mandate: { type: String, maxlength: 60 },
    mandateStatus: { type: String, enum: ['waiting', 'running', 'paused', 'ended'] },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
PledgeSchema.index({ user: 1, createdAt: -1 });
PledgeSchema.index({ campus: 1, status: 1, nextOn: 1 });
PledgeSchema.index({ status: 1, nextOn: 1 });
PledgeSchema.index({ mandate: 1 }, { unique: true, partialFilterExpression: { mandate: { $exists: true } } });

export const GivingProfile = (mongoose.models.GivingProfile as Model<IGivingProfile>) || mongoose.model<IGivingProfile>('GivingProfile', GivingProfileSchema);
export const Appeal = (mongoose.models.Appeal as Model<IAppeal>) || mongoose.model<IAppeal>('Appeal', AppealSchema);
export const Gift = (mongoose.models.Gift as Model<IGift>) || mongoose.model<IGift>('Gift', GiftSchema);
export const Pledge = (mongoose.models.Pledge as Model<IPledge>) || mongoose.model<IPledge>('Pledge', PledgeSchema);
