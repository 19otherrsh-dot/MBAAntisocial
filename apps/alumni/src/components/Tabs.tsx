'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@campus/core/utils';
import styles from '@/app/(app)/app.module.css';

export type Tab = readonly [href: string, label: string];

/** The page of a place someone is on. The first is its front page, so it counts only as itself. */
export const tabAt = (tabs: readonly Tab[], pathname: string): string | undefined =>
  tabs.find(([href], index) => pathname === href || (index > 0 && pathname.startsWith(`${href}/`)))?.[0];

interface TabsProps {
  label: string;
  tabs: readonly Tab[];
  /** Which one is lit, when it does not follow from the address. */
  at?: string;
  /** A second row, for the pages of the one lit above it. */
  under?: boolean;
}

/** Pages within a place. */
export default function Tabs({ label, tabs, at, under }: TabsProps) {
  const pathname = usePathname();
  const here = at ?? tabAt(tabs, pathname);
  const nav = useRef<HTMLElement>(null);
  // On a phone the row is wider than the screen, and the tab they are on may be off the end of it.
  useEffect(() => {
    const lit = nav.current?.querySelector<HTMLElement>('[aria-current]');
    if (lit) nav.current!.scrollLeft = lit.offsetLeft - nav.current!.offsetLeft - (nav.current!.clientWidth - lit.offsetWidth) / 2;
  }, [here]);
  return (
    <nav ref={nav} className={cn(styles.tabs, under && styles.tabsUnder, 'scroll-fade')} aria-label={label}>
      {tabs.map(([href, text]) => (
        <Link key={href} href={href} className={cn(styles.tab, href === here && styles.tabHere)} aria-current={href === here ? 'page' : undefined}>{text}</Link>
      ))}
    </nav>
  );
}
