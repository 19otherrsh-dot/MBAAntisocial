import { z } from 'zod';
import { ApiError } from '../api/errors';
import type { Actor } from '../api/handler';
import { Appeal, Gift, Pledge, SHOWN_AS, type IAppeal, type IGift, type IPledge } from '../models/Giving';
import type { Fund, IPayment } from '../models/Payment';
import { accountOf, providerFor } from '../payments/account';
import { ProviderError, RHYTHMS } from '../payments/provider';
import { startPayment, startStanding, type Bill } from '../payments/start';
import { objectId } from '../routes/schemas';
import { DAY_MS } from '../time';
import { donorSchema, toDonor, type DonorInput } from './donor';
import { taxYearOf } from './law';
import { profileFor } from './papers';
import { isTaking } from './read';
import { LONGEST } from './rhythm';

/** Giving: now, on a day to come, or again and again. */
export const MOST = 100_000_000;
export const giveSchema = z
  .object({
    appeal: objectId,
    amount: z.number().int().min(100, 'At least one rupee.').max(MOST, 'For more than ₹10 lakh, please write to the alumni office.'),
    shown: z.enum(SHOWN_AS, { message: 'Choose one.' }),
    /** Left out for a single gift now. */
    again: z.object({ every: z.enum(RHYTHMS), times: z.number().int().min(1).max(120).nullable(), auto: z.boolean().default(false) }).optional(),
    /** For a promise: the day the first one is due. */
    startsOn: z.coerce.date().optional(),
    donor: donorSchema,
  })
  .refine(({ startsOn, again }) => !startsOn || again, { path: ['startsOn'], message: 'Say how often.' })
  .refine(({ startsOn, again }) => !(startsOn && again?.auto), { path: ['startsOn'], message: 'A gift your bank sends by itself starts today.' })
  .refine(({ again }) => !again?.auto || !again.times || again.times <= LONGEST[again.every], { path: ['again'], message: 'That is longer than a bank will agree to. Ten years is the most.' });
export type GiveInput = z.infer<typeof giveSchema>;
const FURTHEST_DAYS = 366;

async function takingAppeal(campus: string, id: string): Promise<IAppeal> {
  const appeal = await Appeal.findOne({ _id: id, campus }).lean<IAppeal>();
  if (!appeal || appeal.state === 'draft') throw ApiError.notFound('There is no such appeal.');
  if (!isTaking(appeal)) throw ApiError.conflict('This appeal has closed. Thank you for thinking of it.');
  return appeal;
}

/** Which account a gift may go into. A foreign gift goes into the college's registered foreign account, or nowhere. */
async function fundFor(campus: string, donor: Pick<DonorInput, 'citizen'>, appeal: IAppeal): Promise<Fund> {
  if (donor.citizen) return 'main';
  const [account, profile] = await Promise.all([accountOf(campus, 'foreign'), profileFor(campus)]);
  if (!appeal.foreign || !account || !profile.fcra) throw new ApiError(409, 'no_foreign_gifts', 'Your college cannot take gifts from foreign citizens here. The law asks for a separate account. Please write to the alumni office.');
  return 'foreign';
}

/** The donor as they describe themselves now, with last time's number when they ask for it. */
async function donorNow(by: Pick<Actor, 'id' | 'campus' | 'email'>, details: DonorInput) {
  const last = details.keepId ? await Gift.findOne({ campus: by.campus, user: by.id, 'donor.idType': { $exists: true } }).sort({ createdAt: -1 }).select('+donor.idSealed').lean<IGift>() : null;
  const donor = toDonor(details, by.email, last?.donor);
  if ((details.claim || !details.citizen) && !donor.idType) throw ApiError.unprocessable('Some fields need fixing.', { id: 'Enter your number again.' });
  return donor;
}

const billFor = (appeal: IAppeal, gift: IGift, payer: Bill['payer']): Bill => {
  const label = `Gift to ${appeal.title}`;
  return { campus: gift.campus, fund: gift.fund, purpose: 'gift', subject: gift._id, payer, description: label, lines: [{ label, quantity: 1, price: gift.amount, gstRate: 0 }] };
};

/** Writes the gift down as on its way, then opens the payment for it. Nothing half-made is left when that fails. */
async function pay(appeal: IAppeal, by: Actor, gift: Partial<IGift>, start: (bill: Bill) => Promise<IPayment>): Promise<{ payment: string }> {
  const waiting = await Gift.create({ campus: appeal.campus, appeal: appeal._id, giftType: appeal.giftType, user: by.id, donorKey: by.id, ...gift });
  try {
    const payment = await start(billFor(appeal, waiting.toObject(), by));
    await Gift.updateOne({ _id: waiting._id, payment: { $exists: false } }, { $set: { payment: payment._id } });
    return { payment: String(payment._id) };
  } catch (error) {
    await Gift.deleteOne({ _id: waiting._id });
    throw error;
  }
}

export async function give(by: Actor, gradYear: number | null, { appeal: id, amount, shown, again, startsOn, donor: details }: GiveInput, now = new Date()): Promise<{ payment?: string; pledge?: string }> {
  const appeal = await takingAppeal(by.campus, id);
  const fund = await fundFor(by.campus, details, appeal);
  const donor = await donorNow(by, details);
  const common = { amount, fund, shown, donor, ...(gradYear ? { gradYear } : {}) };
  if (!again) return pay(appeal, by, common, startPayment);

  if (again.auto && (fund === 'foreign' || !(await profileFor(by.campus)).auto)) throw ApiError.conflict('Your bank cannot send this one by itself. Choose to be reminded instead.');
  if (startsOn && (startsOn.getTime() < now.getTime() - DAY_MS || startsOn.getTime() > now.getTime() + FURTHEST_DAYS * DAY_MS)) throw ApiError.unprocessable('Some fields need fixing.', { startsOn: 'Choose a day within the next year.' });
  const starts = startsOn ?? now;
  const pledge = await Pledge.create({
    campus: by.campus, appeal: appeal._id, user: by.id, giftType: appeal.giftType, ...common, every: again.every, times: again.times, startsOn: starts, nextOn: starts,
    // One to be paid today only counts once it has been.
    status: startsOn ? 'active' : 'waiting',
  });
  if (startsOn) return { pledge: String(pledge._id) };
  try {
    return await pay(appeal, by, { ...common, pledge: pledge._id }, async (bill) => {
      if (!again.auto) return startPayment(bill);
      const payment = await startStanding(bill, { every: again.every, times: again.times ?? LONGEST[again.every] });
      await Pledge.updateOne({ _id: pledge._id }, { $set: { mandate: payment.mandate, mandateStatus: 'waiting' } });
      return payment;
    });
  } catch (error) {
    await Pledge.deleteOne({ _id: pledge._id });
    throw error;
  }
}

/** Pays the next part of a promise. Early is fine. */
export async function giveNext(by: Actor, id: string): Promise<{ payment: string }> {
  const pledge = await Pledge.findOne({ _id: id, campus: by.campus, user: by.id, status: 'active' }).select('+donor.idSealed').lean<IPledge>();
  if (!pledge) throw ApiError.notFound('That promise is no longer open.');
  if (pledge.mandate) throw ApiError.conflict('Your bank sends this one by itself.');
  // A promise outlives the appeal it was made to.
  const appeal = await Appeal.findById(pledge.appeal).lean<IAppeal>();
  if (!appeal) throw ApiError.notFound('That appeal no longer exists.');
  const { amount, fund, giftType, shown, gradYear, donor } = pledge;
  return pay(appeal, by, { pledge: pledge._id, amount, fund, giftType, shown, gradYear, donor }, startPayment);
}

/** Tells the bank to stop. Says so only when it has. */
export async function stopAtBank({ campus, fund, mandate }: Pick<IPledge, 'campus' | 'fund' | 'mandate'>): Promise<void> {
  const { provider } = await providerFor(campus, fund);
  try {
    await provider.stopMandate(mandate!);
  } catch (error) {
    if (!(error instanceof ProviderError)) throw error;
    // Refused because it had already ended, or never began, is as good as done: nothing can be taken under it.
    const over = error.temporary ? null : await provider.mandate(mandate!, new Set()).catch(() => null);
    if (over?.status !== 'ended' && over?.status !== 'waiting') throw new ApiError(503, 'provider_away', 'The payment company is not answering, so your bank has not been told to stop. Nothing has changed. Try again in a few minutes.');
  }
  await Pledge.updateOne({ mandate }, { $set: { mandateStatus: 'ended' } });
}

export async function stopPledge(by: Pick<Actor, 'id' | 'campus'>, id: string): Promise<void> {
  const pledge = await Pledge.findOne({ _id: id, campus: by.campus, user: by.id, status: { $in: ['active', 'waiting'] } }).lean<IPledge>();
  if (!pledge) throw ApiError.notFound('That has already stopped.');
  if (pledge.mandate && pledge.mandateStatus !== 'ended') await stopAtBank(pledge);
  await Pledge.updateOne({ _id: pledge._id }, { $set: { status: 'stopped' }, $unset: { nextOn: 1 } });
}

export const giftChangeSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('show'), id: objectId, shown: z.enum(SHOWN_AS) }),
  z.object({ action: z.literal('tax'), id: objectId, donor: donorSchema }),
]);
/** Someone changing their mind about being named, or adding their PAN after the fact. */
export async function changeGift(by: Pick<Actor, 'id' | 'campus' | 'email'>, change: z.infer<typeof giftChangeSchema>): Promise<void> {
  const mine = { campus: by.campus, user: by.id };
  const gift = await Gift.findOne({ _id: change.id, ...mine, status: 'given' }).lean<IGift>();
  if (!gift) throw ApiError.notFound('There is no such gift.');
  if (change.action === 'show') {
    // For every gift to this appeal, because the list names a person once.
    await Promise.all([Gift.updateMany({ ...mine, appeal: gift.appeal }, { $set: { shown: change.shown } }), Pledge.updateMany({ ...mine, appeal: gift.appeal }, { $set: { shown: change.shown } })]);
    return;
  }
  const year = taxYearOf(new Date());
  if (gift.donor.idType) throw ApiError.conflict('This gift already has your tax details. To correct them, write to the alumni office.');
  if (taxYearOf(gift.givenAt!) < year - 1) throw ApiError.conflict('The statement for that year has gone to the tax department.');
  // Which account it went into cannot be changed by saying something else later.
  if (!change.donor.claim || change.donor.citizen !== gift.donor.citizen) throw ApiError.unprocessable('Some fields need fixing.', { id: 'Add the number to go on the certificate. If your citizenship was entered wrongly, write to the alumni office.' });
  const donor = await donorNow(by, change.donor);
  await Gift.updateMany({ ...mine, status: 'given', 'donor.idType': { $exists: false }, 'donor.citizen': donor.citizen, givenAt: { $gte: new Date(`${year - 1}-04-01T00:00:00+05:30`) } }, { $set: { donor } });
  await Pledge.updateMany({ ...mine, status: 'active', 'donor.idType': { $exists: false }, 'donor.citizen': donor.citizen }, { $set: { donor } });
}
