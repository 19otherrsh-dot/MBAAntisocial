import type { Metadata } from 'next';
import { billFor } from '@campus/core/billing/papers';
import ProformaSheet from '@campus/ui/payments/ProformaSheet';
import { orNotFound, pageMember } from '@/lib/page-member';

export const metadata: Metadata = { title: 'Proforma invoice' };

export default async function BillPage({ params }: { params: Promise<{ id: string }> }) {
  const { actor } = await pageMember();
  return <ProformaSheet bill={await orNotFound(billFor(actor, (await params).id))} />;
}
