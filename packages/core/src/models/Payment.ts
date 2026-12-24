import mongoose, { Schema, type Model, type Types } from 'mongoose';

/** All money is in paise, as whole numbers. */
const paise = { type: Number, required: true, min: 0, validate: Number.isInteger } as const;

/** What a college needs on its invoices. */
export interface BillingDetails {
  legalName: string;
  address: string;
  /** Empty for a college not registered for GST: it gives receipts, with no tax on them. */
  gstin: string;
  /** Two-digit GST state code. */
  state: string;
  /** Starts every invoice number. */
  prefix: string;
  /** Service codes, as the college's accountant gives them. */
  sac: { event: string; dues: string; plan: string };
}

/** Gifts from foreign sources have to arrive in an account of their own, by law. Everything else goes into the main one. */
export const FUNDS = ['main', 'foreign'] as const;
export type Fund = (typeof FUNDS)[number];

/**
 * A college's own account with the payment provider. Money goes straight into
 * it and never through us. Kept apart from the college's other settings, which
 * are read everywhere, so that its secrets are read in one place only.
 */
export interface IPaymentAccount {
  _id: Types.ObjectId;
  campus: string;
  fund: Fund;
  keyId: string;
  /** Sealed, and never fetched unless asked for by name. */
  keySecret: string;
  webhookSecret: string;
  /** In the address the provider reports to, so a report finds its college. */
  hook: string;
  /** Whether real money moves. */
  live: boolean;
  /** When the provider last reported something that checked out. */
  heardAt?: Date;
  connectedBy: Types.ObjectId;
  connectedAt: Date;
}
const PaymentAccountSchema = new Schema<IPaymentAccount>({
  campus: { type: String, required: true, maxlength: 120 },
  fund: { type: String, enum: FUNDS, default: 'main' },
  keyId: { type: String, required: true, maxlength: 60 },
  keySecret: { type: String, required: true, select: false },
  webhookSecret: { type: String, required: true, select: false },
  hook: { type: String, required: true, unique: true },
  live: { type: Boolean, required: true },
  heardAt: { type: Date },
  connectedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  connectedAt: { type: Date, default: Date.now },
});
PaymentAccountSchema.index({ campus: 1, fund: 1 }, { unique: true });

export interface IBillingProfile extends BillingDetails {
  _id: Types.ObjectId;
  campus: string;
}
const BillingProfileSchema = new Schema<IBillingProfile>({
  campus: { type: String, required: true, unique: true, maxlength: 120 },
  legalName: { type: String, default: '', trim: true, maxlength: 160 },
  address: { type: String, default: '', trim: true, maxlength: 400 },
  gstin: { type: String, default: '', maxlength: 15 },
  state: { type: String, default: '', maxlength: 2 },
  prefix: { type: String, default: '', maxlength: 3 },
  sac: { event: { type: String, default: '', maxlength: 8 }, dues: { type: String, default: '', maxlength: 8 }, plan: { type: String, default: '', maxlength: 8 } },
});

/** `gift` is a donation to a college. `plan` is a college paying for the platform itself. */
export const PAYMENT_PURPOSES = ['event', 'dues', 'gift', 'plan'] as const;
export type PaymentPurpose = (typeof PAYMENT_PURPOSES)[number];
/** `dropped` is one nobody finished. Money can still arrive for it, and is then dealt with. */
export const PAYMENT_STATUSES = ['waiting', 'paid', 'dropped'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

/** Money that came some other way, and was written down by a person. */
export const OFFLINE_WAYS = ['bank', 'cheque', 'cash', 'other'] as const;
export type OfflineWay = (typeof OFFLINE_WAYS)[number];
export interface OfflinePayment {
  how: OfflineWay;
  /** A cheque or transfer number. */
  reference: string;
  /** Tax the payer kept back and paid to the government in our name. Counts as paid. */
  withheld: number;
  byName: string;
}

/** Who an invoice is made out to, when that is an organisation and not whoever pressed the button. */
export interface BillTo {
  campus: string;
  name: string;
  address: string;
  gstin: string;
  state: string;
}

/** One line of a bill. Prices include tax. */
export interface PaymentLine {
  label: string;
  quantity: number;
  price: number;
  gstRate: number;
}

export interface IPayment {
  _id: Types.ObjectId;
  /** Whose money it is: a college, or the platform itself. */
  campus: string;
  /** Which of their accounts it goes into. */
  fund: Fund;
  purpose: PaymentPurpose;
  /** The booking, the membership plan, the gift, or what the college is buying. */
  subject: Types.ObjectId;
  /** Gone once they delete their account; the payment is the college's record too, and stays. */
  payer?: Types.ObjectId;
  payerName: string;
  payerEmail: string;
  description: string;
  lines: PaymentLine[];
  amount: number;
  /** GST state code of where the thing happens, when that is not the college's own. */
  place: string;
  live: boolean;
  orderId?: string;
  /** The provider's id for a standing instruction to the bank, when this is one of its payments. */
  mandate?: string;
  /** Set for money that did not come through the provider. */
  offline?: OfflinePayment;
  billTo?: BillTo;
  /** The provider's id for the money that came in. */
  providerPaymentId?: string;
  method: string;
  /** The provider's charge, tax included. */
  fee: number;
  status: PaymentStatus;
  paidAt?: Date;
  /** When what was paid for had been handed over, or the money sent back. */
  settledAt?: Date;
  /** How much could still be sent back. Taken from before a refund is asked for, so two cannot overlap. */
  refundable: number;
  refunded: number;
  createdAt: Date;
  updatedAt: Date;
}
const PaymentSchema = new Schema<IPayment>(
  {
    campus: { type: String, required: true, maxlength: 120 },
    fund: { type: String, enum: FUNDS, default: 'main' },
    purpose: { type: String, enum: PAYMENT_PURPOSES, required: true },
    subject: { type: Schema.Types.ObjectId, required: true },
    payer: { type: Schema.Types.ObjectId, ref: 'User' },
    payerName: { type: String, required: true, maxlength: 80 },
    payerEmail: { type: String, default: '', maxlength: 200 },
    description: { type: String, required: true, maxlength: 200 },
    lines: [{ _id: false, label: { type: String, required: true, maxlength: 160 }, quantity: { type: Number, required: true, min: 1 }, price: paise, gstRate: { type: Number, default: 0, min: 0, max: 100 } }],
    amount: paise,
    place: { type: String, default: '', maxlength: 2 },
    live: { type: Boolean, required: true },
    orderId: { type: String, maxlength: 60 },
    mandate: { type: String, maxlength: 60 },
    offline: { type: new Schema({ how: { type: String, enum: OFFLINE_WAYS, required: true }, reference: { type: String, default: '', maxlength: 80 }, withheld: { type: Number, default: 0, min: 0 }, byName: { type: String, default: '', maxlength: 80 } }, { _id: false }) },
    billTo: { type: new Schema({ campus: { type: String, required: true, maxlength: 120 }, name: { type: String, required: true, maxlength: 160 }, address: { type: String, default: '', maxlength: 400 }, gstin: { type: String, default: '', maxlength: 15 }, state: { type: String, default: '', maxlength: 2 } }, { _id: false }) },
    providerPaymentId: { type: String, maxlength: 60 },
    method: { type: String, default: '', maxlength: 30 },
    fee: { type: Number, default: 0 },
    status: { type: String, enum: PAYMENT_STATUSES, default: 'waiting' },
    paidAt: { type: Date },
    settledAt: { type: Date },
    refundable: { type: Number, default: 0, min: 0 },
    refunded: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);
PaymentSchema.index({ orderId: 1 }, { unique: true, partialFilterExpression: { orderId: { $exists: true } } });
// One payment at the bank is one payment here, however it was noticed.
PaymentSchema.index({ providerPaymentId: 1 }, { unique: true, partialFilterExpression: { providerPaymentId: { $exists: true } } });
PaymentSchema.index({ mandate: 1 }, { partialFilterExpression: { mandate: { $exists: true } } });
PaymentSchema.index({ 'billTo.campus': 1, createdAt: -1 }, { partialFilterExpression: { 'billTo.campus': { $exists: true } } });
PaymentSchema.index({ campus: 1, createdAt: -1 });
PaymentSchema.index({ campus: 1, paidAt: -1 });
PaymentSchema.index({ purpose: 1, subject: 1 });
PaymentSchema.index({ payer: 1, createdAt: -1 });
PaymentSchema.index({ status: 1, createdAt: 1 });

/** `asked` is ours to send, `sent` is with the provider, and the rest are how it ended. */
export const REFUND_STATUSES = ['asked', 'sent', 'done', 'failed'] as const;
export type RefundStatus = (typeof REFUND_STATUSES)[number];

export interface IRefund {
  _id: Types.ObjectId;
  campus: string;
  fund: Fund;
  payment: Types.ObjectId;
  /** Which of the provider's payments it comes out of. Not the payment's own when someone paid twice. */
  providerPaymentId: string;
  amount: number;
  reason: string;
  /** Names the reason for it, so asking twice for the same thing is asking once. */
  key: string;
  /** Money that came in twice for one bill. Not part of what the bill was for. */
  extra: boolean;
  status: RefundStatus;
  providerRefundId?: string;
  error: string;
  by?: Types.ObjectId;
  byName: string;
  createdAt: Date;
  finishedAt?: Date;
}
const RefundSchema = new Schema<IRefund>(
  {
    campus: { type: String, required: true, maxlength: 120 },
    fund: { type: String, enum: FUNDS, default: 'main' },
    payment: { type: Schema.Types.ObjectId, ref: 'Payment', required: true },
    providerPaymentId: { type: String, required: true, maxlength: 60 },
    amount: { ...paise, min: 1 },
    reason: { type: String, required: true, maxlength: 200 },
    key: { type: String, required: true, unique: true, maxlength: 120 },
    extra: { type: Boolean, default: false },
    status: { type: String, enum: REFUND_STATUSES, default: 'asked' },
    providerRefundId: { type: String, maxlength: 60 },
    error: { type: String, default: '', maxlength: 300 },
    by: { type: Schema.Types.ObjectId, ref: 'User' },
    byName: { type: String, default: '', maxlength: 80 },
    finishedAt: { type: Date },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
RefundSchema.index({ payment: 1, createdAt: 1 });
RefundSchema.index({ status: 1, createdAt: 1 });
RefundSchema.index({ campus: 1, createdAt: -1 });

export interface InvoiceLine extends PaymentLine {
  sac: string;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  total: number;
}
export const INVOICE_KINDS = ['invoice', 'receipt', 'donation', 'credit_note'] as const;
export type InvoiceKind = (typeof INVOICE_KINDS)[number];

/** What a donation receipt says beyond the amount. Copied when it is issued, like the rest. */
export interface DonationFacts {
  /** The appeal it was given to. */
  purpose: string;
  /** The day the money arrived. That decides its tax year, and can be earlier than the receipt. */
  receivedAt: Date;
  /** The cheque, transfer or payment number. */
  reference: string;
  /** What kind of gift, in the tax form's words. */
  type: string;
  mode: string;
  /** The donor's number, with most of it hidden: this is a paper people forward. */
  donorId: string;
  pan: string;
  approval: string;
  fcra: string;
  /** What the donor can and cannot claim, as the law stood. */
  note: string;
}

/** As issued. Nothing here follows later changes to the payment, the person, or the college. */
export interface IInvoice {
  _id: Types.ObjectId;
  campus: string;
  kind: InvoiceKind;
  /** Numbers run without gaps within a series, which is one kind in one financial year. */
  series: string;
  n: number;
  number: string;
  payment: Types.ObjectId;
  refund?: Types.ObjectId;
  seller: { name: string; address: string; gstin: string; state: string };
  buyer: { name: string; email: string; address?: string; gstin?: string };
  donation?: DonationFacts;
  /** Made with practice keys: no money moved, and it proves nothing. */
  test: boolean;
  place: string;
  lines: InvoiceLine[];
  total: number;
  /** For a credit note: the invoice it takes back from. */
  against?: { number: string; issuedAt: Date };
  issuedAt: Date;
}
const money = { type: Number, default: 0 };
const InvoiceSchema = new Schema<IInvoice>({
  campus: { type: String, required: true, maxlength: 120 },
  kind: { type: String, enum: INVOICE_KINDS, required: true },
  series: { type: String, required: true, maxlength: 20 },
  n: { type: Number, required: true, min: 1 },
  number: { type: String, required: true, maxlength: 16 },
  payment: { type: Schema.Types.ObjectId, ref: 'Payment', required: true },
  refund: { type: Schema.Types.ObjectId, ref: 'Refund' },
  seller: { name: String, address: String, gstin: { type: String, default: '' }, state: { type: String, default: '' } },
  buyer: { name: String, email: { type: String, default: '' }, address: { type: String, default: '' }, gstin: { type: String, default: '' } },
  donation: { type: new Schema({ purpose: String, receivedAt: Date, reference: { type: String, default: '' }, type: { type: String }, mode: String, donorId: String, pan: String, approval: String, fcra: String, note: String }, { _id: false }) },
  test: { type: Boolean, default: false },
  place: { type: String, default: '' },
  lines: [{ _id: false, label: String, quantity: Number, price: Number, gstRate: money, sac: { type: String, default: '' }, taxable: money, cgst: money, sgst: money, igst: money, total: money }],
  total: { type: Number, required: true },
  against: { type: new Schema({ number: String, issuedAt: Date }, { _id: false }) },
  issuedAt: { type: Date, default: Date.now },
});
// The first is what keeps numbers from being skipped or used twice; the second, one document per payment and per refund.
InvoiceSchema.index({ campus: 1, series: 1, n: 1 }, { unique: true });
InvoiceSchema.index({ payment: 1, refund: 1 }, { unique: true });

export const PaymentAccount = (mongoose.models.PaymentAccount as Model<IPaymentAccount>) || mongoose.model<IPaymentAccount>('PaymentAccount', PaymentAccountSchema);
export const BillingProfile = (mongoose.models.BillingProfile as Model<IBillingProfile>) || mongoose.model<IBillingProfile>('BillingProfile', BillingProfileSchema);
export const Payment = (mongoose.models.Payment as Model<IPayment>) || mongoose.model<IPayment>('Payment', PaymentSchema);
export const Refund = (mongoose.models.Refund as Model<IRefund>) || mongoose.model<IRefund>('Refund', RefundSchema);
export const Invoice = (mongoose.models.Invoice as Model<IInvoice>) || mongoose.model<IInvoice>('Invoice', InvoiceSchema);
