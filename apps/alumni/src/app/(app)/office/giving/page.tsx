import type { Metadata } from 'next';
import GivingOffice from '@/components/office/giving/GivingOffice';

export const metadata: Metadata = { title: 'Giving' };

export default function Page() {
  return <GivingOffice />;
}
