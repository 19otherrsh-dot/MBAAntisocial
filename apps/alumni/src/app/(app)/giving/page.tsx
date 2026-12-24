import type { Metadata } from 'next';
import Giving from '@/components/giving/Giving';

export const metadata: Metadata = { title: 'Give' };

export default function Page() {
  return <Giving />;
}
