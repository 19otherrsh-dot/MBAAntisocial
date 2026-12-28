'use client';

import { usePathname } from 'next/navigation';
import { useViewer } from '@/lib/client/viewer';
import Tabs, { type Tab } from '../Tabs';

/** What the office does, and the pages it does it on. The first page of each is where its name leads. */
interface Group {
  label: string;
  pages: ReadonlyArray<{ tab: Tab; adminsOnly?: boolean }>;
}
const one = (href: string, label: string): Group => ({ label, pages: [{ tab: [href, label] }] });
const GROUPS: readonly Group[] = [
  one('/office', 'Overview'),
  { label: 'People', pages: [{ tab: ['/office/records', 'Records'] }, { tab: ['/office/approvals', 'Approvals'] }, { tab: ['/office/import', 'Import'] }] },
  one('/office/email', 'Email'),
  one('/organise', 'Events'),
  { label: 'Money', pages: [{ tab: ['/office/giving', 'Giving'] }, { tab: ['/office/memberships', 'Memberships'] }, { tab: ['/office/payments', 'Payments'] }] },
  one('/office/insights', 'Insights'),
  { label: 'More', pages: [{ tab: ['/office/reports', 'Reported posts'] }, { tab: ['/office/log', 'Activity'] }, { tab: ['/office/settings', 'Settings'] }, { tab: ['/office/plan', 'Your plan'], adminsOnly: true }, { tab: ['/office/guide', 'Guide'] }] },
];

export default function OfficeTabs() {
  const { isAdmin } = useViewer();
  const pathname = usePathname();
  const groups = GROUPS.map(({ label, pages }) => ({ label, tabs: pages.filter(({ adminsOnly }) => !adminsOnly || isAdmin).map(({ tab }) => tab) }));
  const isAt = ([href]: Tab) => pathname === href || (href !== '/office' && pathname.startsWith(`${href}/`));
  const open = groups.find(({ tabs }) => tabs.some(isAt));
  return (
    <>
      <Tabs label="Alumni office" tabs={groups.map(({ label, tabs }) => [tabs[0][0], label] as const)} at={open?.tabs[0][0] ?? ''} />
      {open && open.tabs.length > 1 && <Tabs under label={open.label} tabs={open.tabs} at={open.tabs.find(isAt)?.[0]} />}
    </>
  );
}
