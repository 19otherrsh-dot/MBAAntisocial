import type { Metadata } from 'next';
import Membership from '@/components/membership/Membership';

export const metadata: Metadata = { title: 'Membership' };

export default function Page() {
  return <Membership />;
}
