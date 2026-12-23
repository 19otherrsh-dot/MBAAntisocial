import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { brandForMember } from '@campus/core/branding/resolve';
import { EventBooking } from '@campus/core/models/AlumniEvent';
import { readCheckout } from '@campus/core/payments/start';
import BrandStyle from '@campus/ui/BrandStyle';
import Pay from '@/components/Pay';
import { orNotFound, pageMember } from '@/lib/page-member';

export const metadata: Metadata = { title: 'Payment' };

/** On its own, away from the rest of the app: this is the only page allowed to load Razorpay’s form. */
export default async function PayPage({ params }: { params: Promise<{ id: string }> }) {
  const { actor } = await pageMember();
  const checkout = await orNotFound(readCheckout(actor.id, (await params).id));
  const booking = checkout.purpose === 'event' ? await EventBooking.findById(checkout.subject).select('event').lean() : null;
  const back = checkout.purpose === 'event' ? (booking ? `/events/${booking.event}` : '/events') : '/membership';
  if (checkout.status === 'paid') redirect(back);
  const brand = await brandForMember(actor.id, actor.membershipId);
  return <><BrandStyle css={brand?.css} /><Pay checkout={checkout} back={back} college={actor.campusName ?? actor.campus} /></>;
}
