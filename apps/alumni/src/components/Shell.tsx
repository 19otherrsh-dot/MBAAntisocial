'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Building2, CalendarDays, CircleUserRound, Gift, HandHeart, Newspaper, UsersRound } from 'lucide-react';
import { APPS } from '@campus/core/apps';
import College, { type CollegeChoice } from '@campus/ui/College';
import { cn } from '@campus/core/utils';
import { useViewer, type ViewerInfo } from '@/lib/client/viewer';
import Bell from './Bell';
import { LogoMark, Wordmark } from './Logo';
import SignOutButton from './SignOut';
import styles from './shell.module.css';

/** Where someone can go. A new place is a new entry. */
const PLACES: ReadonlyArray<{ href: string; label: string; icon: typeof Newspaper; /** Pages that belong to it and live elsewhere. */ also?: readonly string[]; for?: (viewer: ViewerInfo) => boolean }> = [
  { href: '/home', label: 'News', icon: Newspaper },
  { href: '/events', label: 'Events', icon: CalendarDays },
  { href: '/directory', label: 'Directory', icon: UsersRound, also: ['/chapters', '/people'] },
  { href: '/help', label: 'Help', icon: HandHeart, for: (viewer) => viewer.isAlum },
  { href: '/giving', label: 'Give', icon: Gift, for: (viewer) => viewer.hasAppeals },
  { href: '/office', label: 'Office', icon: Building2, also: ['/organise'], for: (viewer) => viewer.isOffice },
  { href: '/me', label: 'You', icon: CircleUserRound, also: ['/membership', '/payments', '/gifts'] },
];

export default function Shell({ brand, colleges, children }: {
  brand: { name: string; logoUrl: string } | null;
  colleges: CollegeChoice[];
  children: React.ReactNode;
}) {
  const viewer = useViewer();
  const pathname = usePathname();
  const links = PLACES.filter((place) => place.for?.(viewer) ?? true).map(({ href, label, icon: Icon, also = [] }) => {
    const here = [href, ...also].some((path) => pathname === path || pathname.startsWith(`${path}/`));
    return (
      <Link key={href} href={href} className={cn(styles.place, here && styles.here)} aria-current={here ? 'page' : undefined}>
        <Icon size={18} aria-hidden />
        <span>{label}</span>
      </Link>
    );
  });

  return (
    <>
      <a href="#content" className="skip-link">Skip to content</a>
      <header className={styles.header}>
        <div className={styles.bar}>
          <Link href="/home" aria-label={`${APPS.alumni.name}, home`} className={styles.wide}><Wordmark /></Link>
          <Link href="/home" aria-label="Home" className={styles.narrow}><LogoMark size={28} /></Link>
          {/* The switcher names the college when there is a logo or a choice. */}
          {!brand?.logoUrl && colleges.length < 2 && <span className={styles.college}>{viewer.college}</span>}
          <nav className={styles.top} aria-label="Main">{links}</nav>
          <div className={styles.end}>
            <College brand={brand} colleges={colleges} />
            <Bell />
            <div className={styles.wide}><SignOutButton /></div>
          </div>
        </div>
      </header>
      <main id="content" className={styles.main} tabIndex={-1}>{children}</main>
      {/* Only one of the two is ever shown, so only one is ever announced. */}
      <nav data-bottom-bar className={styles.bottom} aria-label="Main">{links}</nav>
    </>
  );
}
