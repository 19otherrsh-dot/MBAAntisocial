import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { brandForMember } from '@campus/core/branding/resolve';
import { EventBooking } from '@campus/core/models/AlumniEvent';
import type { PaymentPurpose } from '@campus/core/models/Payment';
import { billingOf } from '@campus/core/payments/account';
import { readCheckout } from '@campus/core/payments/start';
import BrandStyle from '@campus/ui/BrandStyle';
import Pay from '@campus/ui/payments/Pay';
import { orNotFound, pageMember } from '@/lib/page-member';

export const metadata: Metadata = { title: 'Payment' };

/** Where someone goes back to, by what they were paying for. */
const BACK: Record<PaymentPurpose, (subject: string) => Promise<string> | string> = {
  event: async (subject) => {
    const booking = await EventBooking.findById(subject).select('event').lean();
    return booking ? `/events/${booking.event}` : '/events';
  },
  dues: () => '/membership',
  gift: () => '/gifts',
  plan: () => '/office/plan',
};

/** On its own, away from the rest of the app: this is the only page allowed to load Razorpay’s form. */
export default async function PayPage({ params }: { params: Promise<{ id: string }> }) {
  const { actor } = await pageMember();
  const checkout = await orNotFound(readCheckout(actor.id, (await params).id));
  const back = await BACK[checkout.purpose](checkout.subject);
  if (checkout.status === 'paid') redirect(back);
  const [brand, payee] = await Promise.all([brandForMember(actor.id, actor.membershipId), billingOf(checkout.campus)]);
  return <><BrandStyle css={brand?.css} /><Pay checkout={checkout} back={back} to={checkout.purpose === 'plan' ? payee.legalName : (actor.campusName ?? actor.campus)} /></>;
}
