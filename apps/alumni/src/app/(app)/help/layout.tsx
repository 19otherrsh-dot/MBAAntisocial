import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { currentViewer } from '@campus/core/membership/viewer';
import { profileOf } from '@campus/core/alumni/members';
import HelpTabs from '@/components/help/HelpTabs';

export const metadata: Metadata = { title: 'Help students' };

export default async function HelpLayout({ children }: { children: React.ReactNode }) {
  const viewer = await currentViewer();
  // For show. The routes check for themselves.
  if (viewer.status !== 'member' || !(await profileOf(viewer.actor.id, viewer.actor.campus))) notFound();
  return <><HelpTabs />{children}</>;
}
