import { Gift, Pledge, type IGift, type IPledge } from '../models/Giving';
import type { IPayment } from '../models/Payment';
import { notify } from '../notifications';
import type { Mandate } from '../payments/provider';
import { inRupees } from '../payments/paise';
import { formatDate } from '../utils';
import { nextDue } from './rhythm';

/** Works out from its gifts where a pledge has got to. Safe to repeat. */
export async function tallyPledge(id: unknown, now = new Date()): Promise<IPledge | null> {
  const pledge = await Pledge.findById(id).lean<IPledge>();
  if (!pledge) return null;
  const given = await Gift.countDocuments({ pledge: pledge._id, status: 'given' });
  const next = nextDue(pledge, given, now);
  const status = pledge.status === 'stopped' ? 'stopped' : next ? (given === 0 && pledge.status === 'waiting' ? 'waiting' : 'active') : 'done';
  return Pledge.findOneAndUpdate({ _id: pledge._id }, { $set: { given, status, ...(next ? { nextOn: next } : {}) }, ...(next ? {} : { $unset: { nextOn: 1 } }) }, { returnDocument: 'after' }).lean<IPledge>();
}

/** The gift a payment is for. Later payments from a standing instruction have none yet, and get one like the pledge says. */
async function giftFor(payment: IPayment): Promise<IGift | null> {
  const known = await Gift.findOneAndUpdate({ $or: [{ payment: payment._id }, { _id: payment.subject, payment: { $exists: false } }] }, { $set: { payment: payment._id } }, { returnDocument: 'after' }).lean<IGift>();
  if (known || !payment.mandate) return known;
  const pledge = await Pledge.findOne({ campus: payment.campus, mandate: payment.mandate }).select('+donor.idSealed').lean<IPledge>();
  if (!pledge) return null;
  const { campus, appeal, user, amount, fund, giftType, shown, gradYear, donor } = pledge;
  try {
    return (await Gift.create({ campus, appeal, user, donorKey: String(user), payment: payment._id, pledge: pledge._id, amount, fund, giftType, shown, gradYear, donor })).toObject();
  } catch (error) {
    if ((error as { code?: number }).code === 11000) return Gift.findOne({ payment: payment._id }).lean<IGift>();
    throw error;
  }
}

export async function deliverGift(payment: IPayment): Promise<boolean> {
  const gift = await giftFor(payment);
  if (!gift) return false;
  // One of however many get here at once says thank you.
  const first = await Gift.updateOne({ _id: gift._id, status: 'waiting' }, { $set: { status: 'given', givenAt: payment.paidAt ?? new Date() } });
  const pledge = gift.pledge ? await tallyPledge(gift.pledge) : null;
  if (first.modifiedCount > 0 && gift.user) {
    await notify({
      user: gift.user, kind: 'giving', app: 'alumni', href: '/gifts', entityType: 'gift', entity: gift._id, title: `Thank you for giving ${inRupees(gift.amount)}`,
      body: pledge?.status === 'done' ? 'That completes what you promised. Your receipt is in the app.' : pledge?.nextOn && !pledge.mandate ? `Your receipt is in the app. The next one is due on ${formatDate(pledge.nextOn)}.` : 'Your receipt is in the app.',
    }).catch((error) => console.error('[giving] notice failed:', error));
  }
  return true;
}

/** The college is sending it back. The gift stays on record, as returned. */
export async function takeBackGift(payment: IPayment): Promise<void> {
  const gift = await Gift.findOneAndUpdate({ payment: payment._id, status: 'given' }, { $set: { status: 'returned' } }).lean<IGift>();
  if (gift?.pledge) await tallyPledge(gift.pledge);
}

/** How a standing instruction is doing, as the bank tells it. */
export async function giftStanding(mandate: string, status: Mandate['status']): Promise<void> {
  const was = await Pledge.findOneAndUpdate({ mandate, mandateStatus: { $ne: status } }, { $set: { mandateStatus: status } }).lean<IPledge>();
  if (!was || was.status === 'done' || was.status === 'stopped') return;
  if (status !== 'paused' && status !== 'ended') return;
  // One the bank has given up on is over here too. `giving/chores.ts` makes sure it is over at the provider, so nothing is taken out of the blue.
  await Pledge.updateOne({ _id: was._id, status: { $in: ['active', 'waiting'] } }, { $set: { status: 'stopped' }, $unset: { nextOn: 1 } });
  if (was.status === 'active') {
    await notify({
      user: was.user, kind: 'giving', app: 'alumni', href: '/gifts', entityType: 'pledge', entity: was._id, title: 'Your regular gift has stopped',
      body: status === 'paused' ? `Your bank did not send the last ${inRupees(was.amount)}. Nothing more will be taken unless you start again.` : 'Your bank says it has come to an end. You can start again whenever you like.',
    }).catch((error) => console.error('[giving] notice failed:', error));
  }
}
