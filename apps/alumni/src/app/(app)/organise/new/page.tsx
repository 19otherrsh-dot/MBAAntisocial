import type { Metadata } from 'next';
import NewEvent from '@/components/organise/NewEvent';

export const metadata: Metadata = { title: 'New event' };

export default function Page() {
  return <NewEvent />;
}
