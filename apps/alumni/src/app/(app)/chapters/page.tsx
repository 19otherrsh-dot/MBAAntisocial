import type { Metadata } from 'next';
import Chapters from '@/components/Chapters';

export const metadata: Metadata = { title: 'Chapters' };

export default function ChaptersPage() {
  return <Chapters />;
}
