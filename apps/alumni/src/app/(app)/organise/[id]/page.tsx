import type { Metadata } from 'next';
import RunEvent from '@/components/organise/RunEvent';

export const metadata: Metadata = { title: 'Run an event' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <RunEvent id={(await params).id} />;
}
