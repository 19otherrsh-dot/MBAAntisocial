import { Types } from 'mongoose';
import { ApiError } from '../api/errors';
import { Payment, type BillTo, type Fund, type IPayment, type OfflinePayment, type PaymentLine, type PaymentPurpose } from '../models/Payment';
import { providerFor } from './account';
import { ProviderError, type Rhythm } from './provider';

export interface Bill {
  campus: string;
  fund?: Fund;
  purpose: PaymentPurpose;
  subject: Types.ObjectId | string;
  /** Without an account for someone who has none, such as whoever wrote a cheque. */
  payer: { id?: string; name: string; email: string };
  description: string;
  lines: PaymentLine[];
  place?: string;
  billTo?: BillTo;
}

export const totalOf = (lines: readonly PaymentLine[]) => lines.reduce((sum, line) => sum + line.price * line.quantity, 0);
const LEAST = 100;
const NOT_WORKING = 'Payments are not working right now. Nothing has been charged. Try again in a few minutes.';

const draft = ({ payer, description, place = '', fund = 'main', ...bill }: Bill) => {
  const amount = totalOf(bill.lines);
  // The provider takes nothing below one rupee.
  if (amount < LEAST) throw new Error('A payment has to come to at least one rupee.');
  return { ...bill, fund, place, amount, refundable: amount, description: description.slice(0, 200), payer: payer.id, payerName: payer.name, payerEmail: payer.email };
};

/** Writes the bill down, then tells the provider about it. A bill the provider never heard of is not left lying about. */
async function open(bill: Bill, live: boolean, register: (payment: IPayment) => Promise<Pick<IPayment, 'orderId' | 'mandate'>>): Promise<IPayment> {
  const payment = await Payment.create({ ...draft(bill), live });
  try {
    payment.set(await register(payment));
    await payment.save();
    return payment.toObject();
  } catch (error) {
    await Payment.deleteOne({ _id: payment._id });
    if (error instanceof ProviderError) throw new ApiError(503, 'provider_away', NOT_WORKING);
    throw error;
  }
}

/** Opens a bill for someone to pay. What it comes to is worked out here, from prices we hold; the browser is never asked. */
export async function startPayment(bill: Bill): Promise<IPayment> {
  const { provider, live } = await providerFor(bill.campus, bill.fund);
  return open(bill, live, async ({ _id, amount }) => ({ orderId: (await provider.createOrder({ amount, receipt: String(_id), notes: { for: bill.purpose, payment: String(_id) } })).id }));
}

/** The first of many. Once the person's bank has agreed, it pays this and the rest by itself. */
export async function startStanding(bill: Bill, { every, times }: { every: Rhythm; times: number }): Promise<IPayment> {
  const { provider, live } = await providerFor(bill.campus, bill.fund);
  return open(bill, live, async ({ _id, amount, description }) => ({ mandate: (await provider.startMandate({ amount, every, times, label: description, notes: { for: bill.purpose, payment: String(_id) } })).id }));
}

/** Writes down money that has come some other way. `settle` then deals with it like any other. */
export async function recordPayment(bill: Bill, offline: OfflinePayment, paidAt: Date): Promise<IPayment> {
  return (await Payment.create({ ...draft(bill), live: true, status: 'paid', paidAt, method: offline.how, offline })).toObject();
}

/** Opens a bill to be paid by bank transfer: written down now, and marked when the money is seen. */
export async function awaitTransfer(bill: Bill): Promise<IPayment> {
  return (await Payment.create({ ...draft(bill), live: true, method: 'bank', offline: { how: 'bank', reference: '', withheld: 0, byName: '' } })).toObject();
}

/** What the payment page needs. Only the person paying can open it. */
export async function readCheckout(userId: string, id: string) {
  const payment = await Payment.findOne({ _id: id, payer: userId, offline: { $exists: false } }).lean<IPayment>();
  if (!payment) throw ApiError.notFound('There is no such payment.');
  const { keyId } = payment.status === 'waiting' ? await providerFor(payment.campus, payment.fund) : { keyId: '' };
  return {
    id, campus: payment.campus, purpose: payment.purpose, subject: String(payment.subject), description: payment.description, lines: payment.lines, amount: payment.amount,
    status: payment.status, live: payment.live, keyId, orderId: payment.orderId ?? '', mandate: payment.mandate ?? '', name: payment.payerName, email: payment.payerEmail,
  };
}
export type Checkout = Awaited<ReturnType<typeof readCheckout>>;
