import type { Metadata } from 'next';
import MyGiving from '@/components/giving/MyGiving';

export const metadata: Metadata = { title: 'Your giving' };

export default function Page() {
  return <MyGiving />;
}
