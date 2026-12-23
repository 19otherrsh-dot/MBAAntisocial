import type { Metadata } from 'next';
import ChapterPage from '@/components/ChapterPage';

export const metadata: Metadata = { title: 'Chapter' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <ChapterPage id={(await params).id} />;
}
