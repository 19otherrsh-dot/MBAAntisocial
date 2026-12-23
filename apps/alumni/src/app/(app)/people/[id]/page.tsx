import type { Metadata } from 'next';
import PersonView from '@/components/Person';

export const metadata: Metadata = { title: 'Profile' };

export default async function PersonRoute({ params }: { params: Promise<{ id: string }> }) {
  return <PersonView id={(await params).id} />;
}
