import type { Metadata } from 'next';
import { wordsHere } from '@campus/core/i18n/server';
import Unsubscribe from '@/components/joining/Unsubscribe';

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await wordsHere()).say('Stop emails'), referrer: 'no-referrer', robots: { index: false } });

export default async function UnsubscribePage({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const { token } = await searchParams;
  return <Unsubscribe token={typeof token === 'string' ? token : ''} />;
}
