import type { Metadata } from 'next';
import CollegePlan from '@campus/ui/billing/CollegePlan';
import Head from '@/components/office/Head';

export const metadata: Metadata = { title: 'Your plan' };

export default function Page() {
  return <><Head title="Your plan" body="What your college has, until when, and its invoices." /><CollegePlan /></>;
}
