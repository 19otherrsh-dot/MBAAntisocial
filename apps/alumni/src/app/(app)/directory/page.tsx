import { Suspense } from 'react';
import type { Metadata } from 'next';
import Directory from '@/components/Directory';

export const metadata: Metadata = { title: 'Directory' };

export default function DirectoryPage() {
  return <Suspense><Directory /></Suspense>;
}
