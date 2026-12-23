import type { Metadata } from 'next';
import Events from '@/components/events/Events';

export const metadata: Metadata = { title: 'Events' };

export default function Page() {
  return <Events />;
}
