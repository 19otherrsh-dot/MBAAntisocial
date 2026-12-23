import { Types } from 'mongoose';
import { ApiError } from '../api/errors';
import { Payment, type IPayment, type PaymentLine, type PaymentPurpose } from '../models/Payment';
import { providerFor } from './account';
import { ProviderError } from './provider';

export interface Bill {
  campus: string;
  purpose: PaymentPurpose;
  subject: Types.ObjectId | string;
  payer: { id: string; name: string; email: string };
  description: string;
  lines: PaymentLine[];
  place?: string;
}

export const totalOf = (lines: readonly PaymentLine[]) => lines.reduce((sum, line) => sum + line.price * line.quantity, 0);

/** Opens a bill for someone to pay. What it comes to is worked out here, from prices we hold; the browser is never asked. */
export async function startPayment({ campus, purpose, subject, payer, description, lines, place = '' }: Bill): Promise<IPayment> {
  const { provider, live } = await providerFor(campus);
  const amount = totalOf(lines);
  // The provider takes nothing below one rupee.
  if (amount < 100) throw new Error('A payment has to come to at least one rupee.');
  const payment = await Payment.create({
    campus, purpose, subject, payer: payer.id, payerName: payer.name, payerEmail: payer.email, description: description.slice(0, 200), lines, amount, place, live, refundable: amount,
  });
  try {
    const { id: orderId } = await provider.createOrder({ amount, receipt: String(payment._id), notes: { for: purpose, payment: String(payment._id) } });
    payment.orderId = orderId;
    await payment.save();
    return payment.toObject();
  } catch (error) {
    await Payment.deleteOne({ _id: payment._id });
    if (error instanceof ProviderError) throw new ApiError(503, 'provider_away', 'Payments are not working right now. Nothing has been charged. Try again in a few minutes.');
    throw error;
  }
}

/** What the payment page needs. Only the person paying can open it. */
export async function readCheckout(userId: string, id: string) {
  const payment = await Payment.findOne({ _id: id, payer: userId }).lean<IPayment>();
  if (!payment) throw ApiError.notFound('There is no such payment.');
  const { keyId } = payment.status === 'waiting' ? await providerFor(payment.campus) : { keyId: '' };
  return {
    id, campus: payment.campus, purpose: payment.purpose, subject: String(payment.subject), description: payment.description, lines: payment.lines, amount: payment.amount,
    status: payment.status, live: payment.live, keyId, orderId: payment.orderId ?? '', name: payment.payerName, email: payment.payerEmail,
  };
}
export type Checkout = Awaited<ReturnType<typeof readCheckout>>;
