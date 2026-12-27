import type { Chore } from '../jobs/chores';
import type { ReminderRule } from '../jobs/reminders';
import { Appeal, Gift, Pledge, type IPledge } from '../models/Giving';
import { Payment } from '../models/Payment';
import { inRupees } from '../payments/paise';
import { collect } from '../payments/settle';
import { DAY_MS } from '../time';
import { formatDate } from '../utils';
import { stopAtBank } from './give';
import { chunksOf } from '../batches';

const BATCH = 500;
/** When someone hears about a gift they have promised: how many days after it falls due. After the last, we leave them be. */
const STEPS = [
  { id: 'soon', from: -3, to: 0, title: (amount: string, on: string) => `Your gift of ${amount} is due on ${on}` },
  { id: 'due', from: 0, to: 7, title: (amount: string) => `Your gift of ${amount} is due` },
  { id: 'late', from: 14, to: 21, title: (amount: string) => `Still hoping for your gift of ${amount}?` },
] as const;

export const giftDue: ReminderRule = {
  name: 'gift_due',
  async *collect(now) {
    for (const { id, from, to, title } of STEPS) {
      const promised = Pledge.find({ status: 'active', mandate: { $exists: false }, nextOn: { $gt: new Date(now.getTime() - to * DAY_MS), $lte: new Date(now.getTime() - from * DAY_MS) } }).lean<IPledge>().cursor();
      for await (const pledges of chunksOf(promised)) {
        const appeals = new Map((await Appeal.find({ _id: { $in: pledges.map(({ appeal }) => appeal) } }).select('title').lean()).map((appeal) => [String(appeal._id), appeal.title]));
        yield pledges.map((pledge) => ({
          key: `gift:${String(pledge._id)}:${pledge.nextOn!.getTime()}:${id}`,
          notification: {
            user: pledge.user, kind: 'giving' as const, app: 'alumni' as const, href: '/gifts', entityType: 'pledge', entity: pledge._id,
            title: title(inRupees(pledge.amount), formatDate(pledge.nextOn!)), body: `For ${appeals.get(String(pledge.appeal)) ?? 'your college'}. You can give it, or stop, under You, Giving.`,
          },
        }));
      }
    }
  },
};

/** Gifts banks send by themselves: noticed even when nobody tells us, and stopped for good when they have been stopped here. */
export const STANDING_GIFTS: Chore = {
  name: 'standing gifts',
  async run() {
    const now = new Date();
    const [due, stopping] = await Promise.all([
      Pledge.find({ mandateStatus: { $in: ['waiting', 'running'] }, status: { $in: ['active', 'waiting'] }, nextOn: { $lte: new Date(now.getTime() + DAY_MS) }, createdAt: { $lte: now } }).sort({ nextOn: 1 }).limit(BATCH).lean<IPledge[]>(),
      Pledge.find({ status: 'stopped', mandate: { $exists: true }, mandateStatus: { $ne: 'ended' } }).limit(BATCH).lean<IPledge[]>(),
    ]);
    const work = [...due.map((pledge) => () => collect(pledge.campus, pledge.mandate!)), ...stopping.map((pledge) => () => stopAtBank(pledge))];
    for (const each of work) await each().catch((error) => console.error(JSON.stringify({ level: 'error', msg: 'standing gift not checked', error: String(error) })));
  },
};

/** Gifts and promises nobody went on to pay for, two weeks later. A payment that could still arrive keeps its gift. */
const UNPAID_DAYS = 14;
export const UNPAID_GIFTS: Chore = {
  name: 'unpaid gifts',
  async run() {
    const before = { $lt: new Date(Date.now() - UNPAID_DAYS * DAY_MS) };
    const gifts = await Gift.find({ status: 'waiting', createdAt: before }).limit(BATCH).select('payment').lean();
    const paid = new Set((await Payment.find({ _id: { $in: gifts.flatMap(({ payment }) => payment ?? []) }, status: 'paid' }).select('_id').lean()).map(({ _id }) => String(_id)));
    await Gift.deleteMany({ _id: { $in: gifts.filter(({ payment }) => !paid.has(String(payment))).map(({ _id }) => _id) }, status: 'waiting' });
    await Pledge.deleteMany({ status: 'waiting', createdAt: before, given: 0, mandateStatus: { $in: [null, 'waiting', 'ended'] } });
  },
};
