import type { Types } from 'mongoose';
import { DuesMember, DuesPlan, type DuesTerm, type IDuesMember, type IDuesPlan } from '../models/Dues';
import type { IPayment } from '../models/Payment';
import { notify } from '../notifications';
import { formatDate } from '../utils';
import { nextTerm, standingOf, type Standing } from './terms';

const isDuplicate = (error: unknown) => (error as { code?: number }).code === 11000;

/** The member's record, made with the next number the first time. */
async function memberFor(campus: string, user: Types.ObjectId | string): Promise<IDuesMember> {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const existing = await DuesMember.findOne({ campus, user }).lean<IDuesMember>();
    if (existing) return existing;
    const last = await DuesMember.findOne({ campus }).sort({ n: -1 }).select('n').lean();
    try {
      return (await DuesMember.create({ campus, user, n: (last?.n ?? 0) + 1 })).toObject();
    } catch (error) {
      if (!isDuplicate(error)) throw error;
      await new Promise((resolve) => setTimeout(resolve, Math.random() * 20));
    }
  }
  throw new Error('No membership number could be taken.');
}

const setStanding = ({ lifetime, endsAt }: Standing) => ({ $set: { lifetime, ...(endsAt ? { endsAt } : {}) }, ...(endsAt ? {} : { $unset: { endsAt: 1 } }) });

type Given = Pick<DuesTerm, 'plan' | 'planName' | 'payment' | 'givenBy' | 'note'>;

/** Adds a term. For a payment that already has one, does nothing. */
export async function addTerm(campus: string, user: Types.ObjectId | string, kind: IDuesPlan['kind'], given: Given, now = new Date()): Promise<IDuesMember> {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const member = await memberFor(campus, user);
    if (given.payment && member.terms.some((term) => String(term.payment) === String(given.payment))) return member;
    const term = { ...given, ...nextTerm(kind, member, now) };
    const { $set, ...rest } = setStanding(standingOf([...member.terms, term]));
    // Two at once would otherwise both start on the same day.
    const next = await DuesMember.findOneAndUpdate(
      { _id: member._id, terms: { $size: member.terms.length }, updatedAt: member.updatedAt }, { $push: { terms: term }, $set, ...rest }, { returnDocument: 'after', runValidators: true }
    ).lean<IDuesMember>();
    if (next) return next;
  }
  throw new Error('The membership kept changing.');
}

/** Removes the terms that match, and works out where that leaves them. */
export async function removeTerms(memberId: unknown, match: (term: DuesTerm) => boolean): Promise<DuesTerm[]> {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const member = await DuesMember.findById(memberId).lean<IDuesMember>();
    const gone = member?.terms.filter(match) ?? [];
    if (!member || gone.length === 0) return [];
    const { $set, ...rest } = setStanding(standingOf(member.terms.filter((term) => !match(term))));
    const done = await DuesMember.updateOne({ _id: member._id, updatedAt: member.updatedAt }, { $pull: { terms: { _id: { $in: gone.map((term) => term._id) } } }, $set, ...rest });
    if (done.modifiedCount > 0) return gone;
  }
  throw new Error('The membership kept changing.');
}

export const until = (member: Pick<IDuesMember, 'lifetime' | 'endsAt'>) => (member.lifetime ? 'for life' : `until ${formatDate(member.endsAt!)}`);

export async function deliverDues(payment: IPayment): Promise<boolean> {
  const plan = await DuesPlan.findById(payment.subject).lean<IDuesPlan>();
  // Someone who has deleted their account in the minutes since has nothing to be a member with.
  if (!plan || !payment.payer) return false;
  const before = await DuesMember.findOne({ campus: payment.campus, user: payment.payer }).select('terms.payment lifetime').lean();
  const already = before?.terms.some((term) => String(term.payment) === String(payment._id));
  // Paying again when already a member for life is a mistake worth undoing.
  if (before?.lifetime && !already) return false;
  const member = await addTerm(payment.campus, payment.payer, plan.kind, { plan: plan._id, planName: plan.name, payment: payment._id, note: '' });
  if (!already) {
    await notify({
      user: payment.payer, kind: 'membership', app: 'alumni', href: '/membership', entityType: 'membership', entity: member._id,
      title: `You are a member ${until(member)}`, body: 'Your card is in the app, with a code anyone can check.',
    }).catch((error) => console.error('[dues] notice failed:', error));
  }
  return true;
}

/** The office is sending the money back, and the term with it. */
export async function takeBackDues(payment: IPayment): Promise<void> {
  const member = await DuesMember.findOne({ campus: payment.campus, 'terms.payment': payment._id }).select('_id').lean();
  if (member) await removeTerms(member._id, (term) => String(term.payment) === String(payment._id));
}
