import type { Metadata } from 'next';
import Unsubscribe from '@/components/joining/Unsubscribe';

export const metadata: Metadata = { title: 'Stop emails', referrer: 'no-referrer', robots: { index: false } };

export default async function UnsubscribePage({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const { token } = await searchParams;
  return <Unsubscribe token={typeof token === 'string' ? token : ''} />;
}
