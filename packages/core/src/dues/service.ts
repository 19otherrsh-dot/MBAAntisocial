import { z } from 'zod';
import { containing } from '../alumni/criteria';
import { ApiError } from '../api/errors';
import { pageMeta, paginate, paginationSchema, type Actor } from '../api/handler';
import { appUrl } from '../app-url';
import { recordAudit } from '../audit';
import { instituteFor } from '../institutes/directory';
import AlumniProfile, { type IAlumniProfile } from '../models/AlumniProfile';
import { DuesMember, DuesPlan, PLAN_KINDS, type IDuesMember, type IDuesPlan } from '../models/Dues';
import { Payment } from '../models/Payment';
import { notify } from '../notifications';
import { assertCanSell } from '../payments/account';
import { GST_RATES } from '../payments/gst';
import { startPayment } from '../payments/start';
import { idInCode, isCode, makeCode } from '../security/codes';
import { objectId } from '../routes/schemas';
import { addTerm, removeTerms, until } from './deliver';
import { isCurrent } from './terms';

/** Membership of a college's alumni association: plans, joining, renewing, and the card. */
const CARD = 'member-card';
const cardNumber = (n: number) => String(n).padStart(5, '0');
const cardUrl = (member: Pick<IDuesMember, '_id' | 'cardVersion'>) => appUrl('alumni', `/verify/${makeCode(CARD, String(member._id), member.cardVersion)}`);

const presentPlan = ({ _id, name, kind, about, price, gstRate }: IDuesPlan) => ({ id: String(_id), name, kind, about, price, gstRate });
export type PlanView = ReturnType<typeof presentPlan>;
export const listPlans = async (campus: string): Promise<PlanView[]> =>
  (await DuesPlan.find({ campus, archivedAt: { $exists: false } }).sort({ price: 1 }).lean<IDuesPlan[]>()).map(presentPlan);

type Alum = { actor: Pick<Actor, 'id' | 'name' | 'email' | 'campus'>; profile: Pick<IAlumniProfile, 'gradYear' | 'programme'> | null };

export async function myMembership({ actor, profile }: Alum) {
  const { id: user, campus, name } = actor;
  const [plans, member, institute] = await Promise.all([listPlans(campus), DuesMember.findOne({ campus, user }).lean<IDuesMember>(), instituteFor(campus)]);
  return {
    plans,
    member: member && member.terms.length > 0 ? {
      number: cardNumber(member.n), current: isCurrent(member), lifetime: member.lifetime, endsAt: member.endsAt ?? null, cardUrl: cardUrl(member),
      terms: member.terms.map((term) => ({ id: String(term._id), plan: term.planName, from: term.from, to: term.to ?? null })).reverse(),
    } : null,
    name, college: institute.name, batch: [profile?.programme, profile?.gradYear].filter(Boolean).join(', '),
  };
}
export type MyMembership = Awaited<ReturnType<typeof myMembership>>;

/** Joins or renews. A plan with a price comes back with a payment to make; a free one takes effect at once. */
export async function takePlan({ actor, profile }: Alum, planId: string): Promise<{ payment?: string }> {
  if (!profile) throw ApiError.forbidden('Membership is for people who graduated from here.');
  const { campus, id: user } = actor;
  const plan = await DuesPlan.findOne({ _id: planId, campus, archivedAt: { $exists: false } }).lean<IDuesPlan>();
  if (!plan) throw ApiError.notFound('That plan is no longer offered.');
  const member = await DuesMember.findOne({ campus, user }).lean<IDuesMember>();
  if (member?.lifetime) throw ApiError.conflict('You are already a member for life.');
  if (plan.price === 0) {
    if (isCurrent(member)) throw ApiError.conflict(`You are already a member ${until(member!)}.`);
    await addTerm(campus, user, plan.kind, { plan: plan._id, planName: plan.name, note: '' });
    return {};
  }
  // Someone who closed the payment page and came back carries on with the same one.
  const open = await Payment.findOne({ campus, payer: user, purpose: 'dues', subject: plan._id, status: 'waiting', amount: plan.price, createdAt: { $gt: new Date(Date.now() - 3_600_000) } }).select('_id').lean();
  if (open) return { payment: String(open._id) };
  const payment = await startPayment({
    campus, purpose: 'dues', subject: plan._id, payer: actor, description: `${plan.name} membership`, lines: [{ label: `${plan.name} membership`, quantity: 1, price: plan.price, gstRate: plan.gstRate }],
  });
  return { payment: String(payment._id) };
}

/** Ends every copy of the old card, for someone who has shared a picture of it. */
export async function replaceCard(campus: string, user: string): Promise<void> {
  const changed = await DuesMember.updateOne({ campus, user }, { $inc: { cardVersion: 1 } });
  if (changed.matchedCount === 0) throw ApiError.notFound('You do not have a card.');
}

/** What someone who scans a card is told: that it is real, whose it is, and whether it is in date. Nothing else. */
export async function verifyCard(code: string) {
  const id = idInCode(code);
  const member = id && (await DuesMember.findById(id).lean<IDuesMember>());
  if (!member || !isCode(CARD, code, member.cardVersion)) return null;
  const [profile, institute] = await Promise.all([AlumniProfile.findOne({ campus: member.campus, user: member.user }).select('name gradYear').lean(), instituteFor(member.campus)]);
  if (!profile) return null;
  return { college: institute.name, name: profile.name, gradYear: profile.gradYear, number: cardNumber(member.n), current: isCurrent(member), lifetime: member.lifetime, endsAt: member.endsAt ?? null };
}

/* ───────────────── The office's side ───────────────── */

export const planSchema = z.object({
  name: z.string().trim().min(2, 'Give it a name.').max(60),
  kind: z.enum(PLAN_KINDS),
  about: z.string().trim().max(400).default(''),
  price: z.number().int().min(0).max(100_000_000).refine((price) => price === 0 || price >= 100, 'Free, or at least one rupee.'),
  gstRate: z.number().refine((rate) => (GST_RATES as readonly number[]).includes(rate), 'Choose a rate.').default(0),
});

const planTarget = (id: unknown, name: string) => ({ type: 'plan', id: String(id), label: name });

/** A plan is never edited: people hold what they bought. Changing one is closing it and opening another. */
export async function createPlan(by: Actor, input: z.infer<typeof planSchema>): Promise<PlanView> {
  if (input.price > 0) await assertCanSell(by.campus);
  const plan = await DuesPlan.create({ ...input, campus: by.campus });
  await recordAudit({ actor: by, action: 'plan.created', target: planTarget(plan._id, input.name), detail: { price: input.price, kind: input.kind } });
  return presentPlan(plan.toObject());
}

export async function closePlan(by: Actor, id: string): Promise<void> {
  const plan = await DuesPlan.findOneAndUpdate({ _id: id, campus: by.campus, archivedAt: { $exists: false } }, { $set: { archivedAt: new Date() } }).lean();
  if (!plan) throw ApiError.notFound('That plan has already closed.');
  await recordAudit({ actor: by, action: 'plan.closed', target: planTarget(id, plan.name) });
}

export const DUES_STATES = ['current', 'ending', 'ended'] as const;
export const membersQuery = paginationSchema.extend({ q: z.string().trim().max(80).optional(), state: z.enum(DUES_STATES).optional() });
const ENDING_DAYS = 30;

const stateWhere = (now: Date): Record<(typeof DUES_STATES)[number], Record<string, unknown>> => ({
  current: { $or: [{ lifetime: true }, { endsAt: { $gt: now } }] },
  ending: { lifetime: false, endsAt: { $gt: now, $lte: new Date(now.getTime() + ENDING_DAYS * 86_400_000) } },
  ended: { lifetime: false, endsAt: { $lte: now } },
});

export async function listMembers(campus: string, { q, state, page, limit }: z.infer<typeof membersQuery>, now = new Date()) {
  const people = q ? await AlumniProfile.find({ campus, name: containing(q) }).limit(500).distinct('user') : null;
  const states = stateWhere(now);
  // Whoever has had every term taken back is not on the list.
  const base = { campus, 'terms.0': { $exists: true } };
  const where = { ...base, ...(people ? { user: { $in: people } } : {}), ...(state ? states[state] : {}) };
  const [rows, total, ...counts] = await Promise.all([
    DuesMember.find(where).sort({ n: -1 }).skip(paginate({ page, limit }).skip).limit(limit).lean<IDuesMember[]>(), DuesMember.countDocuments(where),
    ...DUES_STATES.map((each) => DuesMember.countDocuments({ ...base, ...states[each] })),
  ]);
  const profiles = await AlumniProfile.find({ campus, user: { $in: rows.map((row) => row.user) } }).select('user name gradYear').lean();
  const who = new Map(profiles.map((profile) => [String(profile.user), profile]));
  return {
    members: rows.map((row) => ({
      id: String(row._id), number: cardNumber(row.n), name: who.get(String(row.user))?.name ?? '', gradYear: who.get(String(row.user))?.gradYear ?? null,
      current: isCurrent(row, now), lifetime: row.lifetime, endsAt: row.endsAt ?? null,
      terms: row.terms.map((term) => ({ id: String(term._id), plan: term.planName, from: term.from, to: term.to ?? null, paid: Boolean(term.payment), note: term.note })),
    })),
    counts: Object.fromEntries(DUES_STATES.map((each, i) => [each, counts[i]])) as Record<(typeof DUES_STATES)[number], number>,
    pagination: pageMeta({ page, limit }, total),
  };
}
export type MemberList = Awaited<ReturnType<typeof listMembers>>;

export const giveSchema = z.object({ user: objectId, kind: z.enum(PLAN_KINDS), note: z.string().trim().min(3, 'Say why, for whoever looks at this later.').max(200) });

/** For someone who paid another way, or is an honorary member. */
export async function giveMembership(by: Actor, { user, kind, note }: z.infer<typeof giveSchema>): Promise<void> {
  const profile = await AlumniProfile.findOne({ campus: by.campus, user }).select('name').lean();
  if (!profile) throw ApiError.notFound('They are not on your list of members.');
  if ((await DuesMember.findOne({ campus: by.campus, user }).select('lifetime').lean())?.lifetime) throw ApiError.conflict(`${profile.name} is already a member for life.`);
  const member = await addTerm(by.campus, user, kind, { planName: kind === 'lifetime' ? 'Life' : 'One year', givenBy: by.id as unknown as IDuesMember['_id'], note });
  await recordAudit({ actor: by, action: 'dues.given', target: { type: 'membership', id: String(member._id), label: profile.name }, detail: { kind, note } });
  await notify({ user, kind: 'membership', app: 'alumni', href: '/membership', title: `You are a member ${until(member)}`, body: `Added by the alumni office of ${by.campusName}.`, actor: by.id });
}

/** Takes back a term the office gave. One that was paid for goes back with its money, from the payment. */
export async function takeBackTerm(by: Actor, memberId: string, termId: string): Promise<void> {
  const member = await DuesMember.findOne({ _id: memberId, campus: by.campus }).lean<IDuesMember>();
  const term = member?.terms.find((entry) => String(entry._id) === termId);
  if (!member || !term) throw ApiError.notFound('That has already gone.');
  if (term.payment) throw ApiError.conflict('This was paid for. Refund the payment, and it goes too.');
  await removeTerms(member._id, (entry) => String(entry._id) === termId);
  const profile = await AlumniProfile.findOne({ campus: by.campus, user: member.user }).select('name').lean();
  await recordAudit({ actor: by, action: 'dues.taken_back', target: { type: 'membership', id: memberId, label: profile?.name }, detail: { plan: term.planName } });
}

