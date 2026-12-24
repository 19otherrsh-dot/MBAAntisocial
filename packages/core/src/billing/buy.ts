import { z } from 'zod';
import { ApiError } from '../api/errors';
import type { Actor } from '../api/handler';
import { recordAudit } from '../audit';
import { instituteFor, institutes } from '../institutes/directory';
import { CollegePlan, Offering, type ICollegePlan, type IOffering } from '../models/Billing';
import { Payment, type IPayment } from '../models/Payment';
import { accountOf, billingOf } from '../payments/account';
import { GST_STATES, isGstin } from '../payments/gst';
import { invoicesFor } from '../payments/invoices';
import { dropPayment } from '../payments/settle';
import { awaitTransfer, startPayment, type Bill } from '../payments/start';
import { objectId } from '../routes/schemas';
import { billingRules, PLATFORM } from './platform';
import { canBuy, withTax } from './standing';
import { applyStanding, awaited, standingFor } from './state';

/** A college looking after its own plan: what it has, what it could have, and paying for it. */
export const presentOffering = ({ _id, name, about, plan, apps, price, college }: IOffering, rate: number) => ({ id: String(_id), name, about, plan, apps, price, total: withTax(price, rate), agreed: Boolean(college), college: college ?? null });
export type OfferingView = ReturnType<typeof presentOffering>;

const open = { archivedAt: { $exists: false } };
/** Prices everyone sees, and any agreed with this college. */
const offeredTo = (campus: string) => Offering.find({ ...open, $or: [{ college: { $exists: false } }, { college: campus }] }).sort({ price: 1 }).lean<IOffering[]>();

/** Tax is only added by someone registered to charge it. */
export const rateNow = async () => ((await billingOf(PLATFORM)).gstin ? (await billingRules()).gstRate : 0);

export async function myPlan(actor: Pick<Actor, 'campus'>) {
  const { campus } = actor;
  // Someone who has just paid, or just been given longer, should see it.
  institutes.forget();
  const institute = await instituteFor(campus);
  const [{ standing, plan }, rules, rate, offerings, account, saved, asked, paid] = await Promise.all([
    standingFor(institute), billingRules(), rateNow(), offeredTo(campus), accountOf(PLATFORM), CollegePlan.findOne({ campus }).select('billTo').lean<Pick<ICollegePlan, 'billTo'>>(), awaited(campus).lean<IPayment[]>(),
    Payment.find({ campus: PLATFORM, 'billTo.campus': campus, status: 'paid' }).sort({ paidAt: -1 }).limit(50).lean<IPayment[]>(),
  ]);
  const invoices = await invoicesFor([...asked, ...paid].map(({ _id }) => _id));
  const papers = (payment: IPayment) => invoices.filter((invoice) => String(invoice.payment) === String(payment._id)).map(({ _id, number, kind }) => ({ id: String(_id), number, kind }));
  return {
    open: Boolean(rules.openedAt), college: institute.name, apps: institute.apps, standing, canBuy: canBuy(standing), rate, contact: rules.contact,
    current: plan?.terms.at(-1) ? { name: plan.terms.at(-1)!.name, from: plan.terms.at(-1)!.from, to: plan.terms.at(-1)!.to } : null,
    offerings: rules.openedAt ? offerings.map((offering) => presentOffering(offering, rate)) : [],
    ways: { online: Boolean(account), bank: Boolean(rules.bank.account) }, bank: rules.bank, payWithinDays: rules.payWithinDays,
    billTo: saved?.billTo ?? { name: '', address: '', gstin: '', state: '' },
    asked: asked.map((payment) => ({ id: String(payment._id), description: payment.description, amount: payment.amount, at: payment.createdAt, invoices: papers(payment) })),
    paid: paid.map((payment) => ({ id: String(payment._id), description: payment.description, amount: payment.amount, at: payment.paidAt!, invoices: papers(payment) })),
  };
}
export type MyPlan = Awaited<ReturnType<typeof myPlan>>;

export const billToSchema = z
  .object({
    name: z.string().trim().min(2, 'Enter the name your invoices should be made out to.').max(160),
    address: z.string().trim().min(5, 'Enter an address.').max(400),
    gstin: z.string().trim().toUpperCase().refine((value) => value === '' || isGstin(value), 'That is not a valid GSTIN. Check it for a typing mistake.').default(''),
    state: z.string().refine((value) => value in GST_STATES, 'Choose a state.'),
  })
  .refine(({ gstin, state }) => !gstin || gstin.startsWith(state), { path: ['state'], message: 'That GSTIN is for a different state.' });
export const buySchema = z.object({ offering: objectId, how: z.enum(['online', 'bank']), billTo: billToSchema });

export async function buyPlan(by: Actor, { offering: id, how, billTo }: z.infer<typeof buySchema>): Promise<{ payment?: string }> {
  const { campus } = by;
  const [rules, offering, { standing }, rate] = await Promise.all([billingRules(), Offering.findOne({ _id: id, ...open }).lean<IOffering>(), standingFor(await instituteFor(campus)), rateNow()]);
  if (!rules.openedAt || !offering || (offering.college && offering.college !== campus)) throw ApiError.notFound('That plan is no longer offered.');
  if (!canBuy(standing)) throw ApiError.conflict('Your plan has a while to run. To change it before then, write to us.');
  if (how === 'bank' && !rules.bank.account) throw ApiError.conflict('Bank transfer is not set up. Pay online, or write to us.');
  // An earlier request for the same thing gives way to this one, unless its money turns out to have arrived.
  for (const earlier of await awaited(campus).lean<IPayment[]>()) await dropTransfer(earlier);

  await CollegePlan.updateOne({ campus }, { $set: { billTo } }, { upsert: true, runValidators: true });
  const label = `${offering.name}, one year`;
  const bill: Bill = {
    campus: PLATFORM, purpose: 'plan', subject: offering._id, payer: by, description: label, place: billTo.state, billTo: { campus, ...billTo },
    lines: [{ label, quantity: 1, price: withTax(offering.price, rate), gstRate: rate }],
  };
  if (how === 'online') return { payment: String((await startPayment(bill))._id) };
  const payment = await awaitTransfer(bill);
  await recordAudit({ actor: by, action: 'college.plan_asked', target: { type: 'college', label: by.campusName }, detail: { plan: offering.name, amount: payment.amount } });
  await applyStanding(campus);
  return {};
}

/** Lets go of a transfer that has not been made. If a tax invoice went out for it, that is the platform's to cancel. */
async function dropTransfer(payment: IPayment): Promise<void> {
  if ((await invoicesFor([payment._id])).length > 0) throw ApiError.conflict('You already have a tax invoice waiting to be paid. Pay that one, or write to us to cancel it.');
  await dropPayment(payment._id);
}
export async function withdrawTransfer(by: Actor, id: string): Promise<void> {
  const payment = await awaited(by.campus).findOne({ _id: id }).lean<IPayment>();
  if (!payment) throw ApiError.notFound('That has already gone.');
  await dropTransfer(payment);
  await applyStanding(by.campus);
}

/** Before it is paid, a bill to pay from. Not a tax invoice, and it says so. */
export async function readProforma(reader: { billedTo: string } | 'platform', id: string) {
  const payment = await Payment.findOne({ _id: id, campus: PLATFORM, purpose: 'plan', offline: { $exists: true }, status: 'waiting', ...(reader === 'platform' ? {} : { 'billTo.campus': reader.billedTo }) }).lean<IPayment>();
  if (!payment) throw ApiError.notFound('There is no such bill.');
  const [seller, rules] = await Promise.all([billingOf(PLATFORM), billingRules()]);
  return { payment, seller, bank: rules.bank, payWithinDays: rules.payWithinDays };
}
