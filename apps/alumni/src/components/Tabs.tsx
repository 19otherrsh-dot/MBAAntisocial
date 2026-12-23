'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@campus/core/utils';
import styles from '@/app/(app)/app.module.css';

/** Pages within a place. The first is its front page, so it is lit only on itself. */
export default function Tabs({ label, tabs }: { label: string; tabs: ReadonlyArray<readonly [href: string, label: string]> }) {
  const pathname = usePathname();
  return (
    <nav className={styles.tabs} aria-label={label}>
      {tabs.map(([href, text], index) => {
        const here = pathname === href || (index > 0 && pathname.startsWith(`${href}/`));
        return <Link key={href} href={href} className={cn(styles.tab, here && styles.tabHere)} aria-current={here ? 'page' : undefined}>{text}</Link>;
      })}
    </nav>
  );
}
