import { institutes, type Institute } from '../institutes/directory';
import { CollegePlan, type ICollegePlan } from '../models/Billing';
import InstituteModel from '../models/Institute';
import { Payment } from '../models/Payment';
import { DAY_MS } from '../time';
import { billingRules, PLATFORM, type BillingRules } from './platform';
import { standingOf, type Standing } from './standing';

/** Bank transfers colleges have said they will make. */
export const awaited = (campus?: string) => Payment.find({ campus: PLATFORM, purpose: 'plan', status: 'waiting', offline: { $exists: true }, ...(campus ? { 'billTo.campus': campus } : {}) }).sort({ createdAt: 1 });

export interface CollegeStanding {
  institute: Institute;
  plan: Pick<ICollegePlan, 'terms' | 'endsAt'> | null;
  standing: Standing;
}

async function work(all: readonly Institute[], rules: BillingRules, now: Date): Promise<CollegeStanding[]> {
  const [plans, transfers] = await Promise.all([CollegePlan.find({ campus: { $in: all.map(({ key }) => key) } }).lean<ICollegePlan[]>(), awaited().select('billTo.campus createdAt').lean()]);
  const planOf = new Map(plans.map((plan) => [plan.campus, plan]));
  const askedAt = new Map(transfers.map((payment) => [payment.billTo!.campus, payment.createdAt]));
  return all.map((institute) => {
    const plan = planOf.get(institute.key) ?? null;
    const asked = askedAt.get(institute.key);
    const standing = standingOf({
      // Nobody is there to send a bill to.
      openedAt: institute.demo ? null : (rules.openedAt ?? null), graceDays: rules.graceDays, pilot: institute.pilot, paidUntil: plan?.endsAt ?? null,
      transferBy: asked ? new Date(asked.getTime() + rules.payWithinDays * DAY_MS) : null,
    }, now);
    return { institute, plan, standing };
  });
}

export async function allStandings(now = new Date()): Promise<CollegeStanding[]> {
  institutes.forget();
  // Ones with no record of their own are left over from before colleges had them.
  return work((await institutes.list()).filter(({ id }) => id), await billingRules(), now);
}
export async function standingFor(institute: Institute, now = new Date()): Promise<CollegeStanding> {
  return (await work([institute], await billingRules(), now))[0];
}

/**
 * Writes down whether a college is held back, where every check of its limits
 * will see it. Working it out on each of those checks would cost a query a time.
 */
export async function applyStandings(standings: readonly CollegeStanding[]): Promise<number> {
  const wrong = standings.filter(({ institute, standing }) => institute.limited !== (standing.state === 'limited'));
  for (const { institute, standing } of wrong) await InstituteModel.updateOne({ _id: institute.id! }, { $set: { limited: standing.state === 'limited' } });
  if (wrong.length > 0) institutes.forget();
  return wrong.length;
}
export async function applyStanding(campus: string): Promise<void> {
  institutes.forget();
  const institute = await institutes.byKey(campus);
  if (institute?.id) await applyStandings([await standingFor(institute)]);
}
