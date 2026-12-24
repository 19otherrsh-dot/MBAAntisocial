import type { Metadata } from 'next';
import { paperFor } from '@campus/core/billing/papers';
import InvoiceSheet from '@campus/ui/payments/InvoiceSheet';
import { orNotFound, pageAdmin } from '@/lib/page-admin';

export const metadata: Metadata = { title: 'Invoice' };

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await pageAdmin();
  return <InvoiceSheet invoice={await orNotFound(paperFor(actor, (await params).id))} />;
}
