import { yearAfter } from '../dues/terms';
import { institutes } from '../institutes/directory';
import { CollegePlan, Offering, type ICollegePlan, type IOffering, type PlanTerm } from '../models/Billing';
import InstituteModel from '../models/Institute';
import type { IPayment } from '../models/Payment';
import { recordAudit } from '../audit';
import { formatDate } from '../utils';
import { applyStanding } from './state';
import { tellAdmins } from './tell';

const lastOf = (terms: readonly Pick<PlanTerm, 'to'>[]) => terms.reduce<Date | undefined>((latest, { to }) => (!latest || to > latest ? to : latest), undefined);

/** Starts the year a college has paid for, or adds it to the end of the one it is in. */
export async function deliverPlan(payment: IPayment, now = new Date()): Promise<boolean> {
  const campus = payment.billTo?.campus;
  const offering = await Offering.findById(payment.subject).lean<IOffering>();
  if (!campus || !offering) return false;
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const plan = await CollegePlan.findOneAndUpdate({ campus }, {}, { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }).lean<ICollegePlan>();
    if (plan!.terms.some((term) => String(term.payment) === String(payment._id))) return true;
    const from = plan!.endsAt && plan!.endsAt > now ? plan!.endsAt : now;
    const term = { name: offering.name, plan: offering.plan, apps: offering.apps, from, to: yearAfter(from), payment: payment._id };
    // Two payments at once would otherwise both start on the same day.
    const added = await CollegePlan.updateOne({ _id: plan!._id, terms: { $size: plan!.terms.length }, updatedAt: plan!.updatedAt }, { $push: { terms: term }, $set: { endsAt: term.to } });
    if (added.modifiedCount === 0) continue;
    // What was bought takes effect now, even when the new year has not begun: nobody should wait for room they have paid for.
    // An app it leaves out is not closed here. That would shut people out on one click, so it is left to a person: see `unpaidApps`.
    await InstituteModel.updateOne({ key: campus }, { $set: { plan: offering.plan, ...(offering.apps.student ? { 'apps.student': true } : {}), ...(offering.apps.alumni ? { 'apps.alumni': true } : {}) } });
    institutes.forget();
    await applyStanding(campus);
    if (payment.payer) await recordAudit({ actor: { id: String(payment.payer), campus, name: payment.payerName, role: 'admin' }, action: 'college.plan', target: { type: 'college', label: campus }, detail: { plan: offering.name, until: formatDate(term.to), amount: payment.amount } });
    await tellAdmins(campus, { title: `Your ${offering.name} plan runs until ${formatDate(term.to)}`, body: 'Thank you. The invoice is with your plan.' });
    return true;
  }
  throw new Error('The college’s plan kept changing.');
}

/** The platform is sending the money back, and the year with it. */
export async function takeBackPlan(payment: IPayment): Promise<void> {
  const campus = payment.billTo?.campus;
  if (!campus) return;
  const plan = await CollegePlan.findOne({ campus }).lean<ICollegePlan>();
  const left = plan?.terms.filter((term) => String(term.payment) !== String(payment._id)) ?? [];
  if (!plan || left.length === plan.terms.length) return;
  const endsAt = lastOf(left);
  await CollegePlan.updateOne({ _id: plan._id }, { $pull: { terms: { payment: payment._id } }, ...(endsAt ? { $set: { endsAt } } : { $unset: { endsAt: 1 } }) });
  await applyStanding(campus);
}
