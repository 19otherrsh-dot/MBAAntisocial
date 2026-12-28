import type { Metadata } from 'next';
import HiddenNotice from '@campus/ui/moderation/HiddenNotice';

export const metadata: Metadata = { title: 'Something of yours' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <HiddenNotice id={(await params).id} heading="h1" />;
}
