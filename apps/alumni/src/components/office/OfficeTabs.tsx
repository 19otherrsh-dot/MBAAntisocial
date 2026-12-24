'use client';

import { useViewer } from '@/lib/client/viewer';
import Tabs from '../Tabs';

const TABS: ReadonlyArray<readonly [href: string, label: string, adminsOnly?: boolean]> = [
  ['/office', 'Overview'],
  ['/office/approvals', 'Approvals'],
  ['/office/records', 'Records'],
  ['/office/import', 'Import'],
  ['/office/email', 'Email'],
  ['/organise', 'Events'],
  ['/office/memberships', 'Memberships'],
  ['/office/giving', 'Giving'],
  ['/office/payments', 'Payments'],
  ['/office/insights', 'Insights'],
  ['/office/reports', 'Reported posts'],
  ['/office/log', 'Activity'],
  ['/office/settings', 'Settings'],
  ['/office/plan', 'Your plan', true],
  ['/office/guide', 'Guide'],
];

export default function OfficeTabs() {
  const { isAdmin } = useViewer();
  return <Tabs label="Alumni office" tabs={TABS.filter(([, , adminsOnly]) => !adminsOnly || isAdmin).map(([href, label]) => [href, label] as const)} />;
}
