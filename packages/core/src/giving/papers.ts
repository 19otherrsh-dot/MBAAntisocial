import { Appeal, Gift, GivingProfile, type IAppeal, type IGift, type IGivingProfile } from '../models/Giving';
import type { IInvoice, IPayment } from '../models/Payment';
import { DONOR_ID_META, GIFT_MODE_FORM, GIFT_TYPE_META, maskId, taxNote } from './law';

export const BLANK_PROFILE = { pan: '', approval: '', fcra: '', extra: '', auto: false } satisfies Partial<IGivingProfile>;
export const profileFor = async (campus: string) => ({ ...BLANK_PROFILE, ...(await GivingProfile.findOne({ campus }).select('-_id -__v -campus').lean<Omit<IGivingProfile, '_id' | 'campus'>>()) });

export const oneLine = ({ address, city, state, pin, country }: IGift['donor']): string => [address, city, [state, pin].filter(Boolean).join(' '), country].filter(Boolean).join(', ');

/** What a donation receipt says, copied from the gift and the college as they are now. */
export function donationFacts(gift: Pick<IGift, 'fund' | 'amount' | 'mode' | 'giftType' | 'donor'>, appeal: string, profile: Awaited<ReturnType<typeof profileFor>>, { at, reference }: { at: Date; reference: string }): Partial<IInvoice> {
  const { donor, fund, amount, mode } = gift;
  return {
    kind: 'donation', buyer: { name: donor.name, email: donor.email, address: oneLine(donor) },
    donation: {
      purpose: appeal, receivedAt: at, reference, type: GIFT_TYPE_META[gift.giftType].form, mode: GIFT_MODE_FORM[mode], donorId: donor.idType ? `${DONOR_ID_META[donor.idType].label} ${maskId(donor.idTail)}` : '',
      pan: profile.pan, approval: profile.approval, fcra: fund === 'foreign' ? profile.fcra : '',
      note: [taxNote({ fund, at, amount, mode, hasId: Boolean(donor.idType), approval: profile.approval, approvedUntil: profile.approvedUntil, fcra: profile.fcra }), profile.extra].filter(Boolean).join(' '),
    },
  };
}

export async function donationPapers(payment: IPayment): Promise<Partial<IInvoice>> {
  const gift = await Gift.findOne({ payment: payment._id }).lean<IGift>();
  if (!gift) return { kind: 'donation' };
  const [appeal, profile] = await Promise.all([Appeal.findById(gift.appeal).select('title').lean<Pick<IAppeal, 'title'>>(), profileFor(payment.campus)]);
  return donationFacts(gift, appeal?.title ?? payment.description, profile, { at: payment.paidAt ?? new Date(), reference: payment.providerPaymentId ?? payment.offline?.reference ?? '' });
}
