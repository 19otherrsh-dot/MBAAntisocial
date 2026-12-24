import type { Metadata } from 'next';
import Appeal from '@/components/giving/Appeal';

export const metadata: Metadata = { title: 'Give' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <Appeal id={(await params).id} />;
}
