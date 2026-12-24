import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { billingOf } from '@campus/core/payments/account';
import { readCheckout } from '@campus/core/payments/start';
import Pay from '@campus/ui/payments/Pay';
import { orNotFound, pageAdmin } from '@/lib/page-admin';

export const metadata: Metadata = { title: 'Payment' };

/** On its own, away from the rest of the app: this is the only page allowed to load Razorpay’s form. Here, only a college’s plan is ever paid for. */
export default async function PayPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await pageAdmin();
  const checkout = await orNotFound(readCheckout(actor.id, (await params).id));
  const back = '/admin?tab=plan';
  if (checkout.status === 'paid') redirect(back);
  return <Pay checkout={checkout} back={back} to={(await billingOf(checkout.campus)).legalName} />;
}
