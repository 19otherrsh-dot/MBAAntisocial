import type { Metadata } from 'next';
import Feed from '@/components/feed/Feed';

export const metadata: Metadata = { title: 'News' };

export default function Home() {
  return <Feed />;
}
