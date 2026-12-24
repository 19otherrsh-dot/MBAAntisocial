import type { Metadata } from 'next';
import { paperFor } from '@campus/core/billing/papers';
import InvoiceSheet from '@campus/ui/payments/InvoiceSheet';
import { orNotFound, pageMember } from '@/lib/page-member';

export const metadata: Metadata = { title: 'Receipt' };

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { actor } = await pageMember();
  return <InvoiceSheet invoice={await orNotFound(paperFor(actor, (await params).id))} />;
}
