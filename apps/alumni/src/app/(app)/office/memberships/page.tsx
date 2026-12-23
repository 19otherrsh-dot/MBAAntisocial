import type { Metadata } from 'next';
import Memberships from '@/components/office/Memberships';

export const metadata: Metadata = { title: 'Memberships' };

export default function Page() {
  return <Memberships />;
}
