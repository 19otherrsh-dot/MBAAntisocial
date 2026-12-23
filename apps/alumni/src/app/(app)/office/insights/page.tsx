import type { Metadata } from 'next';
import Insights from '@/components/office/insights/Insights';

export const metadata: Metadata = { title: 'Insights' };

export default function Page() {
  return <Insights />;
}
