import { notFound } from 'next/navigation';
import { currentViewer } from '@campus/core/membership/viewer';
import StepUpGate from '@campus/ui/security/StepUpGate';
import OfficeTabs from '@/components/office/OfficeTabs';
import { ledBy } from '@/lib/organiser';

/** Shared by the alumni office, where it is one tab of many, and chapter leads, who have only this. */
export default async function OrganiseLayout({ children }: { children: React.ReactNode }) {
  const viewer = await currentViewer();
  // For show. Every route behind these pages checks for itself.
  if (viewer.status !== 'member') notFound();
  if (viewer.actor.isAlumniOffice) return <StepUpGate setupHref="/me#security"><OfficeTabs />{children}</StepUpGate>;
  if ((await ledBy(viewer.actor)).length === 0) notFound();
  return children;
}
