import type { Metadata } from 'next';
import MyPayments from '@/components/MyPayments';

export const metadata: Metadata = { title: 'Payments' };

export default function Page() {
  return <MyPayments />;
}
