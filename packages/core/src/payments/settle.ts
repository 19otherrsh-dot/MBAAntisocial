import { ApiError } from '../api/errors';
import { Payment, Refund, type IPayment, type PaymentStatus } from '../models/Payment';
import { providerFor } from './account';
import { DELIVERIES } from './deliveries';
import { issueInvoice, UNDELIVERED } from './invoices';
import type { Mandate, TakenPayment } from './provider';
import { askRefund, sendRefund, updateRefund } from './refunds';

/**
 * Settling up. Whatever prompts it (the buyer's browser coming back, a report
 * from the provider, the hourly check, someone in the office), the same thing
 * happens: we ask the provider what was really paid, and act on that. So it
 * does not matter how often a report arrives, in what order, or whether it does
 * at all, and nothing a browser says is ever taken as payment.
 */
export async function settle(payment: IPayment): Promise<PaymentStatus> {
  if (payment.mandate) {
    await collect(payment.campus, payment.mandate);
    return (await Payment.findById(payment._id).select('status').lean())?.status ?? payment.status;
  }
  if (!payment.orderId) {
    // Written down by a person, who has seen the money.
    if (payment.status === 'paid' && !payment.settledAt) await hand(payment);
    return payment.status;
  }
  const { provider } = await providerFor(payment.campus, payment.fund);
  const arrived = (await provider.paymentsOf(payment.orderId)).filter((taken) => taken.captured && taken.amount >= payment.amount).sort((a, b) => a.at.getTime() - b.at.getTime());
  if (arrived.length === 0) return payment.status;

  const kept = await accept(payment, arrived[0]);
  await sendBackExtras(kept, arrived);
  if (!kept.settledAt) await hand(kept);
  return 'paid';
}

/**
 * Everything a standing instruction has brought in since we last looked. The
 * first is the payment its owner opened; each later one becomes a payment of
 * its own, like the first in every way but the date.
 */
export async function collect(campus: string, mandate: string): Promise<Mandate['status'] | null> {
  const payments = await Payment.find({ campus, mandate }).sort({ createdAt: 1 }).lean<IPayment[]>();
  if (payments.length === 0) return null;
  const [first] = payments;
  const { provider } = await providerFor(campus, first.fund);
  const known = new Set(payments.flatMap((payment) => payment.providerPaymentId ?? []));
  const { status, charges } = await provider.mandate(mandate, known);
  const unsettled = payments.filter((payment) => payment.status === 'paid' && !payment.settledAt);
  let opened = payments.find((payment) => payment.status !== 'paid');
  for (const charge of charges.filter((each) => each.captured && each.amount >= first.amount).sort((a, b) => a.at.getTime() - b.at.getTime())) {
    const arrived = opened ? await accept(opened, charge) : await another(first, charge);
    opened = undefined;
    if (arrived && !arrived.settledAt) unsettled.push(arrived);
  }
  for (const payment of unsettled) await hand(payment);
  await DELIVERIES[first.purpose].standing?.(mandate, status);
  return status;
}

/** Null when someone else noticed the same charge first. */
async function another(first: IPayment, taken: TakenPayment): Promise<IPayment | null> {
  const { campus, fund, purpose, subject, payer, payerName, payerEmail, description, lines, amount, place, live, mandate } = first;
  try {
    return (await Payment.create({
      campus, fund, purpose, subject, payer, payerName, payerEmail, description, lines, amount, place, live, mandate, refundable: amount,
      status: 'paid', orderId: taken.orderId || undefined, providerPaymentId: taken.id, method: taken.method, fee: taken.fee, paidAt: taken.at,
    })).toObject();
  } catch (error) {
    if ((error as { code?: number }).code === 11000) return null;
    throw error;
  }
}

/** The first money in is the payment. One conditional update, so however many get here at once, one of them does this. */
async function accept(payment: IPayment, taken: TakenPayment): Promise<IPayment> {
  const accepted = await Payment.findOneAndUpdate(
    { _id: payment._id, status: { $ne: 'paid' } },
    { $set: { status: 'paid', providerPaymentId: taken.id, method: taken.method, fee: taken.fee, paidAt: taken.at, ...(!payment.orderId && taken.orderId ? { orderId: taken.orderId } : {}) } },
    { returnDocument: 'after' }
  ).lean<IPayment>();
  return accepted ?? (await Payment.findById(payment._id).lean<IPayment>())!;
}

/** Someone who paid in two tabs, or whose first try came through late, gets the second one back. */
async function sendBackExtras(payment: IPayment, arrived: TakenPayment[]): Promise<void> {
  for (const extra of arrived.filter((taken) => taken.id !== payment.providerPaymentId)) {
    await askRefund({ payment, amount: extra.amount, reason: 'Paid twice', key: `extra:${extra.id}`, extra: extra.id });
  }
}

async function hand(payment: IPayment): Promise<void> {
  const delivered = await DELIVERIES[payment.purpose].deliver(payment);
  if (delivered) await issueInvoice(payment);
  else await askRefund({ payment, amount: payment.amount, reason: 'No longer available when the payment arrived', key: `${UNDELIVERED}${payment._id}` });
  await Payment.updateOne({ _id: payment._id }, { $set: { settledAt: new Date() } });
}

/** A report from the provider. Unknown orders are not ours: the college may take other payments in the same account. */
export async function settleReport(campus: string, report: { orderId?: string; refundId?: string; mandateId?: string }): Promise<void> {
  const payment = report.orderId && (await Payment.findOne({ campus, orderId: report.orderId }).lean<IPayment>());
  if (payment) await settle(payment);
  if (report.mandateId) await collect(campus, report.mandateId);
  if (report.refundId) await updateRefund(campus, report.refundId);
}

/** The buyer is back from paying, or wants to know. */
export async function checkPayment(userId: string, id: string): Promise<{ status: PaymentStatus }> {
  const payment = await Payment.findOne({ _id: id, payer: userId }).lean<IPayment>();
  if (!payment) throw ApiError.notFound('There is no such payment.');
  return { status: await settle(payment) };
}

/** Marks a bill as given up on. True when it is safe to give away what it was for; false when it turns out to have been paid. */
export async function dropPayment(id: unknown): Promise<boolean> {
  const payment = await Payment.findById(id).lean<IPayment>();
  if (!payment || payment.status === 'dropped') return true;
  if ((await settle(payment)) === 'paid') return false;
  return (await Payment.updateOne({ _id: payment._id, status: 'waiting' }, { $set: { status: 'dropped' } })).modifiedCount > 0;
}

const MINUTE = 60_000;
const BATCH = 200;
/** Money can be slow, but not this slow. */
const LOOK_BACK_DAYS = 4;

/** The hourly safety net, for anything a report should have told us and did not. */
export async function sweepPayments(now = new Date()): Promise<{ checked: number; failed: number }> {
  const recent = { $gt: new Date(now.getTime() - LOOK_BACK_DAYS * 24 * 60 * MINUTE), $lt: new Date(now.getTime() - 10 * MINUTE) };
  const [open, sent, stuck] = await Promise.all([
    Payment.find({ $or: [{ status: { $in: ['waiting', 'dropped'] }, createdAt: recent, offline: { $exists: false } }, { status: 'paid', settledAt: { $exists: false } }] }).sort({ createdAt: 1 }).limit(BATCH).lean<IPayment[]>(),
    Refund.find({ status: 'sent', providerRefundId: { $exists: true } }).sort({ createdAt: 1 }).limit(BATCH).select('campus providerRefundId').lean(),
    // Its job has tried for an hour and stopped.
    Refund.find({ status: 'asked', createdAt: { $lt: new Date(now.getTime() - 120 * MINUTE) } }).sort({ createdAt: 1 }).limit(BATCH).select('_id').lean(),
  ]);
  const work = [...stuck.map(({ _id }) => () => sendRefund(String(_id))), ...open.map((payment) => () => settle(payment)), ...sent.map(({ campus, providerRefundId }) => () => updateRefund(campus, providerRefundId!))];
  let failed = 0;
  for (const each of work) {
    try {
      await each();
    } catch (error) {
      failed += 1;
      console.error(JSON.stringify({ level: 'error', msg: 'payment check failed', error: String(error) }));
    }
  }
  return { checked: work.length, failed };
}
