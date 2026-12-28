import type { Metadata } from 'next';
import { ReceiptText } from 'lucide-react';
import { currentViewer } from '@campus/core/membership/viewer';
import CollegePlan from '@campus/ui/billing/CollegePlan';
import { EmptyState } from '@campus/ui/Display';
import Head from '@/components/office/Head';

export const metadata: Metadata = { title: 'Your plan' };

export default async function Page() {
  const viewer = await currentViewer();
  // For show. The route behind it checks for itself.
  const isAdmin = viewer.status === 'member' && viewer.actor.isAdmin;
  return (
    <>
      <Head title="Your plan" body="What your college has, until when, and its invoices." />
      {isAdmin ? <CollegePlan /> : <EmptyState art={<ReceiptText size={28} />} title="Your college’s admins look after this" body="Ask one of them about the plan or an invoice. What it lets you do is on Overview." />}
    </>
  );
}
