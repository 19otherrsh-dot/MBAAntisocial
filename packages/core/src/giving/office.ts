import { Types } from 'mongoose';
import { z } from 'zod';
import { containing } from '../alumni/criteria';
import { ApiError } from '../api/errors';
import { pageMeta, paginate, paginationSchema, type Actor } from '../api/handler';
import { recordAudit } from '../audit';
import { Appeal, Gift, GivingProfile, Pledge, SHOWN_AS, type IAppeal, type IGift, type IPledge } from '../models/Giving';
import { FUNDS, OFFLINE_WAYS, Payment, type OfflineWay } from '../models/Payment';
import { accountOf, billingOf, providerFor } from '../payments/account';
import { invoicesFor } from '../payments/invoices';
import { ProviderError } from '../payments/provider';
import { settle } from '../payments/settle';
import { recordPayment } from '../payments/start';
import { objectId } from '../routes/schemas';
import { donorSchema, recall, toDonor } from './donor';
import { FIRST_DAY, GIFT_TYPES, isApproved, taxYearOf, type GiftMode } from './law';
import { donationFacts, profileFor } from './papers';
import { presentAppeal, totalsOf } from './read';

/** The alumni office's side of fundraising. */

/* ───────────────── Setting up ───────────────── */

const day = z.coerce.date({ message: 'Choose a date.' });
export const setupSchema = z.object({
  pan: z.string().trim().toUpperCase().regex(/^[A-Z]{5}\d{4}[A-Z]$/, 'Ten characters, such as AAATI1234F.'),
  approval: z.string().trim().max(100).default(''),
  approvedUntil: day.nullable().default(null),
  fcra: z.string().trim().max(40).default(''),
  extra: z.string().trim().max(300).default(''),
  auto: z.boolean().default(false),
});

export async function givingSetup(campus: string) {
  const [profile, billing, main, foreign, standing] = await Promise.all([
    profileFor(campus), billingOf(campus), accountOf(campus), accountOf(campus, 'foreign'), Pledge.countDocuments({ campus, mandate: { $exists: true }, status: 'active' }),
  ]);
  return {
    pan: profile.pan, approval: profile.approval, approvedUntil: profile.approvedUntil ?? null, fcra: profile.fcra, extra: profile.extra, auto: profile.auto,
    checked: profile.checked ? { name: profile.checked.name, accountant: profile.checked.accountant, at: profile.checked.at } : null,
    receipts: Boolean(billing.legalName), account: main && { live: main.live }, foreign: foreign && { live: foreign.live }, standing,
    deduct: isApproved(profile.approval, profile.approvedUntil, new Date()),
  };
}
export type GivingSetup = Awaited<ReturnType<typeof givingSetup>>;

export async function saveSetup(by: Actor, { approvedUntil, ...input }: z.infer<typeof setupSchema>): Promise<void> {
  const before = await profileFor(by.campus);
  if (input.auto && !before.auto) {
    // Switched on at the payment company first, or the first donor to try it finds out for us.
    const { provider } = await providerFor(by.campus);
    const can = await provider.canRecur().catch((error) => {
      if (error instanceof ProviderError) throw new ApiError(503, 'provider_away', 'Razorpay is not answering. Try again in a minute.');
      throw error;
    });
    if (!can) throw ApiError.unprocessable('Some fields need fixing.', { auto: 'Razorpay has not switched on Subscriptions for your account. Ask them to, then come back.' });
  }
  // What the accountant looked at is no longer what donors would get.
  const changed = (['pan', 'approval', 'fcra', 'extra'] as const).some((field) => before[field] !== input[field]);
  await GivingProfile.updateOne(
    { campus: by.campus },
    { $set: { ...input, ...(approvedUntil ? { approvedUntil } : {}) }, $unset: { ...(approvedUntil ? {} : { approvedUntil: 1 }), ...(changed ? { checked: 1 } : {}) } },
    { upsert: true, runValidators: true }
  );
  await recordAudit({ actor: by, action: 'giving.setup', target: { type: 'college', label: by.campusName }, detail: { approval: input.approval, fcra: input.fcra, auto: input.auto } });
}

export const checkedSchema = z.object({ accountant: z.string().trim().min(2, 'Say who looked at it.').max(120) });
export async function markChecked(by: Actor, { accountant }: z.infer<typeof checkedSchema>): Promise<void> {
  const [profile, billing] = await Promise.all([profileFor(by.campus), billingOf(by.campus)]);
  if (!profile.pan || !billing.legalName) throw ApiError.conflict('Fill in the details above first, so there is a receipt to look at.');
  await GivingProfile.updateOne({ campus: by.campus }, { $set: { checked: { by: by.id, name: by.name, accountant, at: new Date() } } });
  await recordAudit({ actor: by, action: 'giving.checked', target: { type: 'college', label: by.campusName }, detail: { accountant } });
}

/** A receipt nobody was given, for the accountant to look at. */
export async function sampleReceipt(campus: string, now = new Date()) {
  const [profile, billing] = await Promise.all([profileFor(campus), billingOf(campus)]);
  const donor = { name: 'Asha Sample', email: 'asha@example.com', citizen: true, address: '12 Lake View Road', city: 'Pune', state: 'Maharashtra', country: 'India', pin: '411001', idType: 'pan' as const, idTail: '234F' };
  const facts = donationFacts({ fund: 'main', amount: 1_000_000, mode: 'electronic', giftType: 'general', donor }, 'Library fund', profile, { at: now, reference: 'pay_SAMPLE' });
  return {
    id: 'sample', kind: 'donation' as const, number: `${billing.prefix || 'ABC'}D/SAMPLE`, issuedAt: now, seller: { name: billing.legalName || 'Your registered name', address: billing.address, gstin: billing.gstin, state: billing.state },
    buyer: facts.buyer!, donation: facts.donation, place: billing.state, test: true, total: 1_000_000, against: undefined,
    lines: [{ label: 'Gift to Library fund', quantity: 1, price: 1_000_000, gstRate: 0, sac: '', taxable: 1_000_000, cgst: 0, sgst: 0, igst: 0, total: 1_000_000 }],
  };
}

/** What still stands between a college and taking gifts, in the order to do it. Empty when nothing does. */
export function missing(setup: Pick<GivingSetup, 'account' | 'receipts' | 'pan' | 'checked'>): string[] {
  return [
    !setup.account && 'Connect your Razorpay account, under Payments, Setup.',
    !setup.receipts && 'Add the registered name and address for receipts, under Payments, Setup.',
    !setup.pan && 'Add your college’s PAN, under Set-up.',
    // Practice keys are for finding out what a receipt looks like.
    setup.account?.live && !setup.checked && 'Have your accountant look at a sample receipt, under Set-up.',
  ].filter((each): each is string => Boolean(each));
}

/* ───────────────── Appeals ───────────────── */

export const appealSchema = z.object({
  title: z.string().trim().min(3, 'Give it a name.').max(100),
  about: z.string().trim().max(4000).default(''),
  goal: z.number().int().min(0).max(100_000_000_000).default(0),
  suggested: z.array(z.number().int().min(100).max(100_000_000)).max(5, 'Five at most.').default([]),
  giftType: z.enum(GIFT_TYPES),
  endsAt: day.nullable().default(null),
  contest: z.boolean().default(false),
  wall: z.boolean().default(true),
  foreign: z.boolean().default(false),
});
const target = (id: unknown, label: string) => ({ type: 'appeal', id: String(id), label });

async function checkAppeal(campus: string, { endsAt, foreign }: z.infer<typeof appealSchema>) {
  if (endsAt && endsAt < new Date()) throw ApiError.unprocessable('Some fields need fixing.', { endsAt: 'Choose a day to come.' });
  if (foreign) {
    const setup = await givingSetup(campus);
    if (!setup.foreign || !setup.fcra) throw ApiError.unprocessable('Some fields need fixing.', { foreign: 'This needs your FCRA registration and a separate Razorpay account, under Set-up.' });
  }
}
const fields = ({ endsAt, ...input }: z.infer<typeof appealSchema>) => ({ set: { ...input, suggested: [...new Set(input.suggested)].sort((a, b) => a - b), ...(endsAt ? { endsAt } : {}) }, unset: endsAt ? {} : { endsAt: 1 as const } });

export async function createAppeal(by: Actor, input: z.infer<typeof appealSchema>): Promise<{ id: string }> {
  await checkAppeal(by.campus, input);
  const appeal = await Appeal.create({ ...fields(input).set, campus: by.campus });
  return { id: String(appeal._id) };
}

const mine = async (campus: string, id: string): Promise<IAppeal> => {
  const appeal = await Appeal.findOne({ _id: id, campus }).lean<IAppeal>();
  if (!appeal) throw ApiError.notFound('There is no such appeal.');
  return appeal;
};

export async function updateAppeal(by: Actor, id: string, input: z.infer<typeof appealSchema>): Promise<void> {
  const appeal = await mine(by.campus, id);
  if (appeal.state === 'closed') throw ApiError.conflict('This appeal has closed.');
  await checkAppeal(by.campus, input);
  // People gave on the strength of what it was for, and it is on their receipts.
  if (appeal.giftType !== input.giftType && (await Gift.exists({ appeal: appeal._id, status: { $ne: 'waiting' } }))) throw ApiError.unprocessable('Some fields need fixing.', { giftType: 'Gifts have already come in as this kind. Open another appeal instead.' });
  const { set, unset } = fields(input);
  await Appeal.updateOne({ _id: appeal._id }, { $set: set, $unset: unset }, { runValidators: true });
  if (appeal.state === 'open') await recordAudit({ actor: by, action: 'appeal.updated', target: target(id, input.title) });
}

export async function openAppeal(by: Actor, id: string): Promise<void> {
  const appeal = await mine(by.campus, id);
  if (appeal.state === 'open') return;
  const [first] = missing(await givingSetup(by.campus));
  if (first) throw ApiError.conflict(first);
  if (appeal.endsAt && appeal.endsAt < new Date()) throw ApiError.conflict('Its last day has passed. Change that first.');
  await Appeal.updateOne({ _id: appeal._id }, { $set: { state: 'open', ...(appeal.openedAt ? {} : { openedAt: new Date() }) } });
  await recordAudit({ actor: by, action: 'appeal.opened', target: target(id, appeal.title), detail: { goal: appeal.goal } });
}
export async function closeAppeal(by: Actor, id: string): Promise<void> {
  const appeal = await mine(by.campus, id);
  if (appeal.state === 'draft') {
    await Appeal.deleteOne({ _id: appeal._id, state: 'draft' });
    return;
  }
  await Appeal.updateOne({ _id: appeal._id }, { $set: { state: 'closed' } });
  await recordAudit({ actor: by, action: 'appeal.closed', target: target(id, appeal.title) });
}

export async function givingDesk(campus: string) {
  const [setup, appeals, promised] = await Promise.all([
    givingSetup(campus), Appeal.find({ campus }).sort({ createdAt: -1 }).limit(200).lean<IAppeal[]>(),
    Pledge.aggregate<{ _id: Types.ObjectId; n: number }>([{ $match: { campus, status: 'active' } }, { $group: { _id: '$appeal', n: { $sum: 1 } } }]),
  ]);
  const totals = await totalsOf(appeals.map(({ _id }) => _id));
  const pledges = new Map(promised.map(({ _id, n }) => [String(_id), n]));
  return { setup, missing: missing(setup), appeals: appeals.map((appeal) => ({ ...presentAppeal(appeal, totals.get(String(appeal._id))), pledges: pledges.get(String(appeal._id)) ?? 0 })) };
}
export type GivingDesk = Awaited<ReturnType<typeof givingDesk>>;

/* ───────────────── Gifts ───────────────── */

export const giftsQuery = paginationSchema.extend({ q: z.string().trim().max(80).optional(), appeal: objectId.optional(), show: z.enum(['given', 'no_id', 'returned']).default('given') });
const WHERE = {
  given: { status: 'given' as const },
  /** Missing what the yearly statement needs. */
  no_id: { status: 'given' as const, 'donor.idType': { $exists: false } },
  returned: { status: 'returned' as const },
};

export async function listGifts(campus: string, { q, appeal, show, page, limit }: z.infer<typeof giftsQuery>) {
  const where = { campus, ...WHERE[show], ...(appeal ? { appeal: new Types.ObjectId(appeal) } : {}), ...(q ? { $or: [{ 'donor.name': containing(q) }, { 'donor.email': containing(q) }] } : {}) };
  const [gifts, total, sum] = await Promise.all([
    Gift.find(where).sort({ givenAt: -1 }).skip(paginate({ page, limit }).skip).limit(limit).lean<IGift[]>(), Gift.countDocuments(where),
    Gift.aggregate<{ raised: number }>([{ $match: where }, { $group: { _id: null, raised: { $sum: '$amount' } } }]),
  ]);
  const payments = gifts.flatMap(({ payment }) => payment ?? []);
  const [titles, invoices, paid] = await Promise.all([Appeal.find({ campus }).select('title').lean(), invoicesFor(payments), Payment.find({ _id: { $in: payments } }).select('live offline method').lean()]);
  const title = new Map(titles.map((each) => [String(each._id), each.title]));
  const how = new Map(paid.map((payment) => [String(payment._id), payment]));
  return {
    gifts: gifts.map((gift) => ({
      id: String(gift._id), appeal: title.get(String(gift.appeal)) ?? '', amount: gift.amount, fund: gift.fund, at: gift.givenAt ?? gift.createdAt, returned: gift.status === 'returned', shown: gift.shown, gradYear: gift.gradYear ?? null, email: gift.donor.email,
      donor: recall(gift.donor), hasId: Boolean(gift.donor.idType), live: how.get(String(gift.payment))?.live ?? true, method: how.get(String(gift.payment))?.method ?? '',
      papers: invoices.filter((invoice) => String(invoice.payment) === String(gift.payment)).map(({ _id, number }) => ({ id: String(_id), number })),
    })),
    raised: sum[0]?.raised ?? 0, pagination: pageMeta({ page, limit }, total),
  };
}
export type GiftList = Awaited<ReturnType<typeof listGifts>>;

const MODE_OF: Record<OfflineWay, GiftMode> = { bank: 'electronic', cheque: 'electronic', cash: 'cash', other: 'other' };
export const recordSchema = z.object({
  appeal: objectId,
  amount: z.number().int().min(100, 'At least one rupee.').max(100_000_000_000),
  how: z.enum(OFFLINE_WAYS),
  reference: z.string().trim().max(80).default(''),
  at: day,
  fund: z.enum(FUNDS).default('main'),
  email: z.union([z.literal(''), z.email('Enter an email address.')]).default(''),
  gradYear: z.number().int().min(1940).max(2100).nullable().default(null),
  shown: z.enum(SHOWN_AS, { message: 'Choose one.' }),
  donor: donorSchema,
  /** Made by the form when it opens, so pressing the button twice is one gift. */
  once: z.string().regex(/^[\w-]{8,60}$/),
});

/** A cheque, a transfer, cash at a reunion: money that came some other way, written down so it counts and gets a receipt. */
export async function recordGift(by: Actor, input: z.infer<typeof recordSchema>): Promise<{ receipt: string | null }> {
  const appeal = await mine(by.campus, input.appeal);
  const wrong = (field: string, message: string) => ApiError.unprocessable('Some fields need fixing.', { [field]: message });
  if (appeal.state === 'draft') throw ApiError.conflict('Open the appeal first.');
  if (input.at > new Date()) throw wrong('at', 'That is in the future.');
  if (input.at < FIRST_DAY) throw wrong('at', 'Gifts before 1 April 2026 fall under the old tax law and its forms. Keep those in your own books.');
  if (input.how !== 'cash' && input.reference.length < 3) throw wrong('reference', 'Enter the cheque or transfer number.');
  const [setup, foreign] = [await givingSetup(by.campus), !input.donor.citizen];
  if (!setup.receipts || !setup.pan) throw ApiError.conflict('Finish the set-up first, so there is something to put on the receipt.');
  if (foreign !== (input.fund === 'foreign')) throw wrong('fund', foreign ? 'A foreign citizen’s gift has to be in your FCRA account.' : 'Your FCRA account is only for foreign gifts.');
  if (foreign && (!setup.fcra || input.how !== 'bank')) throw wrong('how', setup.fcra ? 'A foreign gift has to arrive by bank transfer, in your FCRA account.' : 'Your college needs FCRA registration to take this. Add it under Set-up.');

  const _id = new Types.ObjectId();
  const donor = toDonor({ ...input.donor, keepId: false }, input.email);
  const gift = await Gift.create({
    _id, campus: by.campus, appeal: appeal._id, donorKey: input.email ? `email:${input.email.toLowerCase()}` : `once:${input.once}`, amount: input.amount, fund: input.fund, giftType: appeal.giftType,
    mode: MODE_OF[input.how], shown: input.shown, ...(input.gradYear ? { gradYear: input.gradYear } : {}), donor, once: `${by.campus}:${input.once}`,
  }).catch((error: { code?: number }) => {
    if (error.code === 11000) return null;
    throw error;
  });
  if (!gift) throw ApiError.conflict('That gift has already been recorded.');
  const label = `Gift to ${appeal.title}`;
  const recorded = recordPayment(
    { campus: by.campus, fund: input.fund, purpose: 'gift', subject: _id, payer: { name: donor.name, email: donor.email }, description: label, lines: [{ label, quantity: 1, price: input.amount, gstRate: 0 }] },
    { how: input.how, reference: input.reference, withheld: 0, byName: by.name }, input.at
  );
  // Without its payment it is nothing, and would stand in the way of trying again.
  const payment = await recorded.catch(async (error) => { await Gift.deleteOne({ _id }); throw error; });
  await settle(payment);
  await recordAudit({ actor: by, action: 'gift.recorded', target: { type: 'gift', id: String(_id), label: `${donor.name}: ${appeal.title}`.slice(0, 200) }, detail: { amount: input.amount, how: input.how, reference: input.reference } });
  return { receipt: String((await invoicesFor([payment._id]))[0]?._id ?? '') || null };
}

/** Puts right, or fills in, what a donor's tax details say. */
export async function changeDonor(by: Actor, id: string, input: z.infer<typeof donorSchema>): Promise<void> {
  const gift = await Gift.findOne({ _id: id, campus: by.campus, status: 'given' }).select('+donor.idSealed').lean<IGift>();
  if (!gift) throw ApiError.notFound('There is no such gift.');
  if (taxYearOf(gift.givenAt!) < taxYearOf(new Date()) - 1) throw ApiError.conflict('The statement for that year has gone to the tax department.');
  if (input.citizen !== gift.donor.citizen) throw ApiError.unprocessable('Some fields need fixing.', { citizen: 'This decides which account the money may be in. Refund the gift, and have it given again.' });
  await Gift.updateOne({ _id: gift._id }, { $set: { donor: toDonor(input, gift.donor.email, gift.donor) } });
  await recordAudit({ actor: by, action: 'gift.details', target: { type: 'gift', id, label: gift.donor.name } });
}

/* ───────────────── Promises ───────────────── */

export const pledgesQuery = paginationSchema.extend({ show: z.enum(['active', 'late', 'done', 'stopped']).default('active') });
export async function listPledges(campus: string, { show, page, limit }: z.infer<typeof pledgesQuery>, now = new Date()) {
  const where = { campus, ...(show === 'late' ? { status: 'active' as const, mandate: { $exists: false }, nextOn: { $lt: now } } : { status: show }) };
  const [pledges, total, titles] = await Promise.all([
    Pledge.find(where).sort({ nextOn: 1, createdAt: -1 }).skip(paginate({ page, limit }).skip).limit(limit).lean<IPledge[]>(), Pledge.countDocuments(where), Appeal.find({ campus }).select('title').lean(),
  ]);
  const title = new Map(titles.map((each) => [String(each._id), each.title]));
  return {
    pledges: pledges.map((pledge) => ({
      id: String(pledge._id), name: pledge.donor.name, email: pledge.donor.email, appeal: title.get(String(pledge.appeal)) ?? '', amount: pledge.amount, every: pledge.every, times: pledge.times, given: pledge.given,
      nextOn: pledge.nextOn ?? null, late: pledge.status === 'active' && !pledge.mandate && Boolean(pledge.nextOn && pledge.nextOn < now), auto: Boolean(pledge.mandate), status: pledge.status,
    })),
    pagination: pageMeta({ page, limit }, total),
  };
}
export type PledgeList = Awaited<ReturnType<typeof listPledges>>;

/** Whether disconnecting an account would leave people's banks paying into something nobody here can see or stop. */
export async function assertNothingStanding(campus: string): Promise<void> {
  const count = await Pledge.countDocuments({ campus, mandate: { $exists: true }, mandateStatus: { $in: ['waiting', 'running'] } });
  if (count > 0) throw ApiError.conflict(`${count === 1 ? 'One person’s regular gift is' : `${count} people’s regular gifts are`} collected through this account. They have to end first, or their banks would go on paying where nobody here could see it.`);
}
