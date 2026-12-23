'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@campus/core/utils';
import styles from '@/app/(app)/app.module.css';

const TABS = [
  ['/office', 'Overview'],
  ['/office/approvals', 'Approvals'],
  ['/office/records', 'Records'],
  ['/office/import', 'Import'],
  ['/office/email', 'Email'],
  ['/office/reports', 'Reported posts'],
  ['/office/log', 'Activity'],
  ['/office/settings', 'Settings'],
] as const;

export default function OfficeTabs() {
  const pathname = usePathname();
  return (
    <nav className={styles.tabs} aria-label="Alumni office">
      {TABS.map(([href, label]) => (
        <Link key={href} href={href} className={cn(styles.tab, pathname === href && styles.tabHere)} aria-current={pathname === href ? 'page' : undefined}>{label}</Link>
      ))}
    </nav>
  );
}
