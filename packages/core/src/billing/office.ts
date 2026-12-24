import { z } from 'zod';
import { ApiError } from '../api/errors';
import type { Actor } from '../api/handler';
import { recordAudit } from '../audit';
import { institutes } from '../institutes/directory';
import { APP_IDS } from '../models/Institute';
import { Offering, PlatformBilling, type IOffering } from '../models/Billing';
import { Payment, type IPayment } from '../models/Payment';
import { billingOf, paymentSetup } from '../payments/account';
import { GST_RATES } from '../payments/gst';
import { invoicesFor, issueInvoice } from '../payments/invoices';
import { cancelUnpaid } from '../payments/refunds';
import { settle } from '../payments/settle';
import { PLAN_IDS } from '../plans/registry';
import { formatDate } from '../utils';
import { presentOffering, rateNow } from './buy';
import { asPlatform, billingRules, PLATFORM } from './platform';
import { allStandings, applyStanding, applyStandings, awaited, type CollegeStanding } from './state';
import { tellAdmins } from './tell';

/** Apps a college has open and is not paying for. */
const unpaidApps = ({ institute, plan, standing }: CollegeStanding) => (standing.state === 'paid' ? APP_IDS.filter((app) => institute.apps[app] && !plan!.terms.at(-1)!.apps[app]) : []);

/** The platform's side: what it charges, who has paid, and transfers it has seen arrive. */
export async function billingDesk() {
  const [rules, setup, rate, offerings, standings, asked] = await Promise.all([
    billingRules(), paymentSetup(PLATFORM), rateNow(), Offering.find({ archivedAt: { $exists: false } }).sort({ price: 1 }).lean<IOffering[]>(), allStandings(), awaited().lean<IPayment[]>(),
  ]);
  const invoices = await invoicesFor(asked.map(({ _id }) => _id));
  return {
    rules, setup, rate, offerings: offerings.map((offering) => presentOffering(offering, rate)),
    colleges: standings.map((each) => {
      const { institute, plan, standing } = each;
      return { id: institute.id!, key: institute.key, name: institute.name, open: institute.status === 'active', plan: plan?.terms.at(-1)?.name ?? null, unpaidApps: unpaidApps(each), ...standing };
    }),
    asked: asked.map((payment) => ({ id: String(payment._id), college: payment.billTo!.campus, by: payment.payerName, email: payment.payerEmail, description: payment.description, amount: payment.amount, at: payment.createdAt, invoice: invoices.find((invoice) => String(invoice.payment) === String(payment._id))?.number ?? null })),
  };
}
export type BillingDesk = Awaited<ReturnType<typeof billingDesk>>;

export const rulesSchema = z.object({
  gstRate: z.number().refine((rate) => (GST_RATES as readonly number[]).includes(rate), 'Choose a rate.'),
  graceDays: z.coerce.number({ message: 'Enter a number of days.' }).int('Use a whole number.').min(0).max(90, 'Use 0 to 90.'),
  payWithinDays: z.coerce.number({ message: 'Enter a number of days.' }).int('Use a whole number.').min(1, 'Use 1 to 120.').max(120, 'Use 1 to 120.'),
  contact: z.union([z.literal(''), z.email('Enter an email address.')]),
  bank: z
    .object({ name: z.string().trim().max(120), account: z.string().trim().regex(/^(\d{6,20})?$/, 'Numbers only.'), ifsc: z.string().trim().toUpperCase().regex(/^([A-Z]{4}0[A-Z0-9]{6})?$/, 'Eleven characters, such as SBIN0001234.'), bank: z.string().trim().max(120) })
    .refine(({ account, name, ifsc }) => !account || (name && ifsc), { path: ['ifsc'], message: 'A transfer needs the account name and IFSC as well.' }),
});
export async function saveRules(by: Actor, rules: z.infer<typeof rulesSchema>): Promise<void> {
  await PlatformBilling.updateOne({ key: 'platform' }, { $set: rules }, { upsert: true, runValidators: true });
  // The number is where money is sent, so a change to it is worth being able to look back on.
  await recordAudit({ actor: asPlatform(by), action: 'billing.rules', target: { type: 'platform', label: 'Billing' }, detail: { gstRate: rules.gstRate, graceDays: rules.graceDays, payWithinDays: rules.payWithinDays, account: rules.bank.account.slice(-4) } });
  await applyStandings(await allStandings());
}

/** Begins asking colleges to pay, or stops. */
export async function setCharging(by: Actor, on: boolean): Promise<void> {
  if (on) {
    const [billing, rules, setup, offered] = await Promise.all([billingOf(PLATFORM), billingRules(), paymentSetup(PLATFORM), Offering.exists({ archivedAt: { $exists: false } })]);
    if (!billing.legalName) throw ApiError.conflict('Fill in what your invoices say first.');
    if (!setup.account && !rules.bank.account) throw ApiError.conflict('Connect Razorpay, or add a bank account, so there is a way to pay.');
    if (!offered) throw ApiError.conflict('Add at least one price first.');
    if (rules.openedAt) return;
  }
  await PlatformBilling.updateOne({ key: 'platform' }, on ? { $set: { openedAt: new Date() } } : { $unset: { openedAt: 1 } }, { upsert: true });
  await recordAudit({ actor: asPlatform(by), action: on ? 'billing.opened' : 'billing.closed', target: { type: 'platform', label: 'Billing' } });
  await applyStandings(await allStandings());
}

export const offeringSchema = z.object({
  name: z.string().trim().min(2, 'Give it a name.').max(60),
  about: z.string().trim().max(400).default(''),
  plan: z.enum(PLAN_IDS),
  apps: z.object(Object.fromEntries(APP_IDS.map((app) => [app, z.boolean()])) as Record<(typeof APP_IDS)[number], z.ZodBoolean>).refine((apps) => APP_IDS.some((app) => apps[app]), 'Choose at least one app.'),
  // Whole rupees: with those, adding tax and taking it off again always comes out even.
  price: z.number().int().min(100, 'At least one rupee.').max(10_000_000_000).refine((price) => price % 100 === 0, 'Whole rupees only.'),
  college: z.string().max(120).nullable().default(null),
});
export async function addOffering(by: Actor, { college, ...input }: z.infer<typeof offeringSchema>): Promise<{ id: string }> {
  if (college && !(await institutes.byKey(college))) throw ApiError.unprocessable('Some fields need fixing.', { college: 'There is no such college.' });
  const offering = await Offering.create({ ...input, ...(college ? { college } : {}) });
  await recordAudit({ actor: asPlatform(by), action: 'billing.price_added', target: { type: 'price', id: String(offering._id), label: input.name }, detail: { price: input.price, ...(college ? { college } : {}) } });
  return { id: String(offering._id) };
}
export async function closeOffering(by: Actor, id: string): Promise<void> {
  const offering = await Offering.findOneAndUpdate({ _id: id, archivedAt: { $exists: false } }, { $set: { archivedAt: new Date() } }).lean();
  if (!offering) throw ApiError.notFound('That price has already closed.');
  await recordAudit({ actor: asPlatform(by), action: 'billing.price_closed', target: { type: 'price', id, label: offering.name } });
}

const transfer = async (id: string) => {
  const payment = await awaited().findOne({ _id: id }).lean<IPayment>();
  if (!payment) throw ApiError.notFound('That has already been dealt with.');
  return payment;
};

export const receivedSchema = z.object({
  reference: z.string().trim().min(3, 'Enter the transfer’s reference number.').max(80),
  at: z.coerce.date({ message: 'Choose a date.' }),
  /** Tax the college kept back and pays to the government for us. */
  withheld: z.number().int().min(0).default(0),
});
/** The money is in the bank. From here it is like any other payment: the plan starts and the invoice goes out. */
export async function transferReceived(by: Actor, id: string, { reference, at, withheld }: z.infer<typeof receivedSchema>): Promise<void> {
  const payment = await transfer(id);
  if (at > new Date()) throw ApiError.unprocessable('Some fields need fixing.', { at: 'That is in the future.' });
  if (withheld > payment.amount / 4) throw ApiError.unprocessable('Some fields need fixing.', { withheld: 'That is more tax than anyone keeps back. Check the figure.' });
  const paid = await Payment.findOneAndUpdate({ _id: payment._id, status: 'waiting' }, { $set: { status: 'paid', paidAt: at, offline: { how: 'bank', reference, withheld, byName: by.name } } }, { returnDocument: 'after' }).lean<IPayment>();
  if (!paid) throw ApiError.conflict('That has already been dealt with.');
  await settle(paid);
  await recordAudit({ actor: { ...asPlatform(by), campus: payment.billTo!.campus }, action: 'college.plan_paid', target: { type: 'college', label: payment.billTo!.name }, detail: { plan: payment.description, amount: payment.amount, withheld, reference } });
}

/** Some colleges cannot pay without the tax invoice in hand. Once it is out, only a credit note takes it back. */
export async function invoiceFirst(by: Actor, id: string): Promise<{ number: string }> {
  const payment = await transfer(id);
  const { number } = await issueInvoice(payment);
  await recordAudit({ actor: { ...asPlatform(by), campus: payment.billTo!.campus }, action: 'college.plan_invoiced', target: { type: 'college', label: payment.billTo!.name }, detail: { number } });
  await tellAdmins(payment.billTo!.campus, { title: `Tax invoice ${number} is ready`, body: `For ${payment.description}. Your plan starts as soon as the transfer arrives.` });
  return { number };
}

export async function letTransferGo(by: Actor, id: string): Promise<void> {
  const payment = await transfer(id);
  const dropped = await Payment.updateOne({ _id: payment._id, status: 'waiting' }, { $set: { status: 'dropped' } });
  if (dropped.modifiedCount === 0) throw ApiError.conflict('That has already been dealt with.');
  // An invoice that has gone out is never deleted. A credit note takes it back.
  if ((await invoicesFor([payment._id])).length > 0) await cancelUnpaid(payment, by);
  await recordAudit({ actor: { ...asPlatform(by), campus: payment.billTo!.campus }, action: 'college.plan_let_go', target: { type: 'college', label: payment.billTo!.name }, detail: { asked: formatDate(payment.createdAt) } });
  await applyStanding(payment.billTo!.campus);
}
