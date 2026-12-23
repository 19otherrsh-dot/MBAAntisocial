import type { Metadata } from 'next';
import Me from '@/components/profile/Me';

export const metadata: Metadata = { title: 'You' };

export default function MePage() {
  return <Me />;
}
