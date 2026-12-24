import { after } from 'next/server';
import type { Types } from 'mongoose';
import { ApiError } from '../api/errors';
import { drain, enqueue, type JobHandler } from '../jobs/queue';
import { Payment, Refund, type IPayment, type IRefund } from '../models/Payment';
import { providerFor } from './account';
import { issueCreditNote } from './invoices';
import { ProviderError, type SentRefund } from './provider';

/**
 * Sending money back. Written down first, then sent by a background job that
 * can be repeated: the provider knows each refund by our own id for it, so
 * trying again after a lost answer never pays anyone twice.
 */
export const REFUND_JOB = 'payment.refund';

interface Ask {
  payment: Pick<IPayment, '_id' | 'campus' | 'fund' | 'providerPaymentId' | 'offline'>;
  amount: number;
  reason: string;
  /** Names what it is for. The same thing asked twice is one refund. */
  key: string;
  by?: { id: string; name: string };
  /** For money that arrived twice: the provider's id for the second lot. */
  extra?: string;
}

/** False when it had already been asked for. */
export async function askRefund({ payment, amount, reason, key, by, extra }: Ask): Promise<boolean> {
  const refund = await Refund.create({
    campus: payment.campus, fund: payment.fund, payment: payment._id, providerPaymentId: extra ?? payment.providerPaymentId ?? 'by hand', amount, reason, key, extra: Boolean(extra), by: by?.id, byName: by?.name ?? '',
  }).catch((error: { code?: number }) => {
    if (error.code === 11000) return null;
    throw error;
  });
  if (!refund) return false;
  if (!extra) {
    // Set aside before anything is sent, so two refunds together can never come to more than was paid.
    const set = await Payment.updateOne({ _id: payment._id, status: 'paid', refundable: { $gte: amount } }, { $inc: { refundable: -amount } });
    if (set.modifiedCount === 0) {
      await Refund.deleteOne({ _id: refund._id });
      throw ApiError.conflict('That is more than is left to refund.');
    }
  }
  if (payment.offline) {
    // It did not come through the provider, so it cannot go back that way. Whoever records this has sent it themselves.
    await apply(refund.toObject(), { id: 'by hand', status: 'processed' });
    return true;
  }
  await enqueue({ type: REFUND_JOB, campus: payment.campus, payload: { refundId: String(refund._id) }, dedupeKey: `refund:${refund._id}` });
  sendSoon();
  return true;
}

/** Takes back an invoice that went out before its money, which never came. No money moves. */
export async function cancelUnpaid(payment: IPayment, by: { id: string; name: string }): Promise<void> {
  const refund = await Refund.create({
    campus: payment.campus, fund: payment.fund, payment: payment._id, providerPaymentId: 'never paid', amount: payment.amount, reason: 'Never paid', key: `unpaid:${payment._id}`, status: 'done', by: by.id, byName: by.name, finishedAt: new Date(),
  });
  await issueCreditNote(refund.toObject());
}

/** Straight after the reply. The hourly run is there for when this fails. */
function sendSoon(): void {
  try {
    after(() => drain([refundHandler as JobHandler], 25_000).then(() => undefined));
  } catch {
    // Not in a web request, so whatever is running this works through jobs in its own way.
  }
}

/** Writes down how a refund stands. Hearing the same news twice changes nothing. */
async function apply(refund: IRefund, { id, status }: SentRefund): Promise<void> {
  if (status === 'failed') return giveUp(refund, 'The bank refused it.');
  const settled = status === 'processed';
  const moved = await Refund.findOneAndUpdate(
    { _id: refund._id, status: { $in: settled ? ['asked', 'sent'] : ['asked'] } },
    { $set: { status: settled ? 'done' : 'sent', providerRefundId: id, error: '', ...(settled ? { finishedAt: new Date() } : {}) } }
  ).lean();
  // Counted once, when it first leaves our hands.
  if (moved?.status === 'asked' && !refund.extra) await Payment.updateOne({ _id: refund.payment }, { $inc: { refunded: refund.amount } });
  await issueCreditNote(refund);
}

async function giveUp(refund: IRefund, error: string): Promise<void> {
  const was = await Refund.findOneAndUpdate({ _id: refund._id, status: { $in: ['asked', 'sent'] } }, { $set: { status: 'failed', error: error.slice(0, 300), finishedAt: new Date() } }).lean();
  if (!was || refund.extra) return;
  // The money is still the college's, and can be sent back another way or tried again.
  await Payment.updateOne({ _id: refund.payment }, { $inc: { refundable: refund.amount, ...(was.status === 'sent' ? { refunded: -refund.amount } : {}) } });
}

export async function sendRefund(refundId: string): Promise<void> {
  const refund = await Refund.findOne({ _id: refundId, status: 'asked' }).lean<IRefund>();
  if (!refund) return;
  try {
    const { provider } = await providerFor(refund.campus, refund.fund);
    await apply(refund, await provider.refund(refund.providerPaymentId, { amount: refund.amount, key: `refund-${refundId}` }));
  } catch (error) {
    // A plain no is final. Keys that have stopped working are for the office to put right, and then it goes through.
    if (error instanceof ProviderError && !error.temporary && error.status !== 401) return giveUp(refund, error.message);
    await Refund.updateOne({ _id: refund._id }, { $set: { error: (error as Error).message.slice(0, 300) } });
    throw error;
  }
}

export const refundHandler: JobHandler<{ refundId: string }> = {
  type: REFUND_JOB,
  async run({ refundId }) {
    await sendRefund(refundId);
    return { done: true };
  },
};

/** Asks how a refund we have sent is getting on. */
export async function updateRefund(campus: string, providerRefundId: string): Promise<void> {
  const refund = await Refund.findOne({ campus, providerRefundId, status: 'sent' }).lean<IRefund>();
  if (refund) await apply(refund, await (await providerFor(campus, refund.fund)).provider.refundStatus(providerRefundId));
}

export const refundsOf = (payments: Types.ObjectId[]) => Refund.find({ payment: { $in: payments } }).sort({ createdAt: 1 }).lean<IRefund[]>();
