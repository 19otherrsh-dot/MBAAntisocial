import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { currentViewer } from '@campus/core/membership/viewer';
import StepUpGate from '@campus/ui/security/StepUpGate';
import OfficeTabs from '@/components/office/OfficeTabs';

export const metadata: Metadata = { title: 'Alumni office' };

export default async function OfficeLayout({ children }: { children: React.ReactNode }) {
  const viewer = await currentViewer();
  // For show. Every route behind these pages checks for itself.
  if (viewer.status !== 'member' || !viewer.actor.isAlumniOffice) notFound();
  return (
    <StepUpGate setupHref="/me#security">
      <OfficeTabs />
      {children}
    </StepUpGate>
  );
}
