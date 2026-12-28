'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronDown, LogOut, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { menuFor, canSee, isActive, type NavGroup, type NavItem } from './navigation';
import { useViewer } from './viewer';
import { Avatar } from '@campus/ui/Display';
import { LogoMark } from '@/components/brand/Logo';
import College from '@campus/ui/College';
import type { ShellBrand } from './AppShell';
import { useMe } from '@/lib/client/me';
import { leave } from '@/lib/client/leave';
import { usePersistentFlag } from '@campus/ui/client/hooks';
import { cn } from '@campus/core/utils';
import { ROLE_META } from '@campus/core/constants';
import styles from './shell.module.css';
import { studiesLine } from '@campus/core/portals/studies';
import { usePortal } from '@/lib/client/portal';
import { APPS } from '@campus/core/apps';

interface SidebarProps {
  brand: ShellBrand;
  collapsed: boolean;
  onToggle: () => void;
}

export default function Sidebar({ brand, collapsed, onToggle }: SidebarProps) {
  const portal = usePortal();
  const { me } = useMe();
  const viewer = useViewer();

  // The menu is longer than most screens, so it moves to where someone is.
  const pathname = usePathname();
  const menu = useRef<HTMLElement>(null);
  const loaded = me !== null;
  useEffect(() => {
    menu.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest' });
  }, [pathname, loaded]);

  return (
    <aside className={cn(styles.sidebar, collapsed && styles.collapsed)} aria-label="Menu">
      <div className={styles.brandRow}>
        <Link href="/home" className={styles.brand} aria-label={`${APPS.student.name} home`}>
          <LogoMark size={26} />
          {!collapsed && (
            <span
              className={styles.brandName}
              style={{ marginLeft: 8, fontWeight: 'calc(680 + var(--heavier))', letterSpacing: '-0.035em', fontSize: 16 }}
            >
              Anti<span style={{ color: 'var(--accent)' }}>social</span>
            </span>
          )}
        </Link>
        <button
          className={styles.collapseBtn}
          onClick={onToggle}
          aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'}
        >
          {collapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
        </button>
      </div>

      {!collapsed && <College brand={brand} colleges={me?.colleges ?? []} className={styles.college} />}

      <nav ref={menu} className={styles.nav} aria-label="Main">
        {menuFor(portal).map((group) => {
          const items = group.items.filter((item) => canSee(item, viewer));
          return items.length > 0 && <Group key={group.key} group={group} items={items} rail={collapsed} />;
        })}
      </nav>

      {me && (
        <div className={styles.sidebarFooter}>
          <Link href="/profile" className={styles.userRow} title="Your profile">
            <span className="sr-only">Your profile: </span>
            <Avatar name={me.name} image={me.image} seed={me.id} size={30} />
            <span className={styles.userMeta}>
              <span className={cn(styles.userName, 'truncate')}>{me.name}</span>
              <span className={cn(styles.userSub, 'truncate')}>
                {me.role === 'admin' || me.role === 'placement_office'
                  ? ROLE_META[me.role].label
                  : studiesLine(me)}
              </span>
            </span>
          </Link>
          <button type="button" className={styles.iconButton} onClick={() => leave('/login')} aria-label="Sign out" title="Sign out">
            <LogOut size={16} />
          </button>
        </div>
      )}
    </aside>
  );
}

/**
 * One part of the menu. It folds away, and this browser remembers that, except
 * for the part someone is in: a menu should always show where they are. The
 * narrow rail has no headings to open, so it shows everything.
 */
function Group({ group, items, rail }: { group: NavGroup; items: NavItem[]; rail: boolean }) {
  const pathname = usePathname();
  const { unreadMessages } = useMe();
  const [folded, setFolded] = usePersistentFlag(`menu-folded-${group.key}`, false);

  const here = items.some((item) => isActive(pathname, item.href));
  const open = !group.label || rail || here || !folded;

  return (
    <div className={styles.navGroup}>
      {group.label && !rail && (
        <button
          type="button"
          className={styles.navGroupToggle}
          aria-expanded={open}
          disabled={here}
          onClick={() => setFolded(!folded)}
        >
          {group.label}
          {!here && <ChevronDown size={14} className={cn(styles.navGroupArrow, !open && styles.navGroupArrowFolded)} aria-hidden />}
        </button>
      )}
      {open &&
        items.map((item) => {
          const active = isActive(pathname, item.href);
          const unread = item.showsUnreadMessages && unreadMessages > 0;
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(styles.navItem, active && styles.navItemActive)}
              aria-current={active ? 'page' : undefined}
              title={rail ? item.label : undefined}
            >
              <span className={styles.navIcon}>
                <Icon size={17} strokeWidth={active ? 2.2 : 1.8} />
              </span>
              <span className={styles.navLabel}>{item.label}</span>
              {unread && (
                <span className={styles.navCount} aria-label={`${unreadMessages} unread`}>
                  {unreadMessages > 9 ? '9+' : unreadMessages}
                </span>
              )}
            </Link>
          );
        })}
    </div>
  );
}
