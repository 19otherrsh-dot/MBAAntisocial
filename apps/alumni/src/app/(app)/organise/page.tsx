import type { Metadata } from 'next';
import RunList from '@/components/organise/RunList';

export const metadata: Metadata = { title: 'Run events' };

export default function Page() {
  return <RunList />;
}
