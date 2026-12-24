import type { Metadata } from 'next';
import { billFor } from '@campus/core/billing/papers';
import ProformaSheet from '@campus/ui/payments/ProformaSheet';
import { orNotFound, pageAdmin } from '@/lib/page-admin';

export const metadata: Metadata = { title: 'Proforma invoice' };

export default async function BillPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await pageAdmin();
  return <ProformaSheet bill={await orNotFound(billFor(actor, (await params).id))} />;
}
