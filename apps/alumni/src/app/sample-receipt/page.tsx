import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { sampleReceipt } from '@campus/core/giving/office';
import InvoiceSheet from '@campus/ui/payments/InvoiceSheet';
import { pageMember } from '@/lib/page-member';

export const metadata: Metadata = { title: 'Sample receipt' };

/** For the college’s accountant. Made up, and marked so. */
export default async function SampleReceiptPage() {
  const { actor } = await pageMember();
  if (!actor.isAlumniOffice) notFound();
  return <InvoiceSheet invoice={await sampleReceipt(actor.campus)} />;
}
