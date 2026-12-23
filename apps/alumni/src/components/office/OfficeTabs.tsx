'use client';

import Tabs from '../Tabs';

const TABS = [
  ['/office', 'Overview'],
  ['/office/approvals', 'Approvals'],
  ['/office/records', 'Records'],
  ['/office/import', 'Import'],
  ['/office/email', 'Email'],
  ['/organise', 'Events'],
  ['/office/memberships', 'Memberships'],
  ['/office/payments', 'Payments'],
  ['/office/insights', 'Insights'],
  ['/office/reports', 'Reported posts'],
  ['/office/log', 'Activity'],
  ['/office/settings', 'Settings'],
  ['/office/guide', 'Guide'],
] as const;

export default function OfficeTabs() {
  return <Tabs label="Alumni office" tabs={TABS} />;
}
