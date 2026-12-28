'use client';

import { useCallback, useEffect, ViewTransition } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import Sidebar from './Sidebar';
import BottomNav from './BottomNav';
import { PushReconciler, ScreenReporter } from './ShellEffects';
import NotificationBell from './NotificationBell';
import QuickFind from './QuickFind';
import ThemeToggle from './ThemeToggle';
import { titleForPath } from './navigation';
import { MeProvider, useMe } from '@/lib/client/me';
import { GameProvider } from '@/lib/client/game';
import GameHud from '@/components/game/GameHud';
import GameLayer from '@/components/game/GameLayer';
import LoadProblem from '@campus/ui/LoadProblem';
import { useLiveLink, useRealtime } from '@/lib/client/realtime';
import { api } from '@campus/ui/client/api';
import { NOW_AND_THEN, useNews } from '@campus/ui/client/useNews';
import { userChannel } from '@campus/core/realtime';
import { usePersistentFlag } from '@campus/ui/client/hooks';
import { LogoMark } from '@/components/brand/Logo';
import { cn } from '@campus/core/utils';
import styles from './shell.module.css';
import { usePortal } from '@/lib/client/portal';
import { APPS } from '@campus/core/apps';
import { STAFF_ROLES, type UserRole } from '@campus/core/constants';

const COLLAPSE_KEY = 'sidebar-collapsed';

/** The college being looked at, when it has a look of its own. */
export type ShellBrand = { name: string; logoUrl: string } | null;

export default function AppShell({ children, brand, role }: { children: React.ReactNode; brand: ShellBrand; role: UserRole | null }) {
  // Points, streaks and levels are for people who study here. Staff would only have them in the way.
  const plays = !role || !STAFF_ROLES.includes(role);
  return (
    <MeProvider role={role}>
      <GameProvider>
        <ShellFrame brand={brand} plays={plays}>{children}</ShellFrame>
        {plays && <GameLayer />}
      </GameProvider>
    </MeProvider>
  );
}

function ShellFrame({ children, brand, plays }: { children: React.ReactNode; brand: ShellBrand; plays: boolean }) {
  const portal = usePortal();
  const pathname = usePathname();
  const router = useRouter();
  const { me, problem } = useMe();

  /*
   * A new account sees onboarding once, before anything else. Routed from the
   * live account rather than the session token, which is a snapshot. Skipping
   * is recorded too, so this cannot loop. Staff run the place rather than study
   * there, so they are not asked what they study.
   */
  const needsOnboarding = Boolean(me && !me.onboardedAt && !STAFF_ROLES.includes(me.role));
  useEffect(() => {
    if (needsOnboarding && pathname !== '/onboarding') router.replace('/onboarding');
  }, [needsOnboarding, pathname, router]);

  // Read straight from localStorage through an external store, so the stored
  // preference does not have to be copied into state by an effect.
  const [collapsed, setCollapsed] = usePersistentFlag(COLLAPSE_KEY, false);

  const toggle = useCallback(() => setCollapsed(!collapsed), [collapsed, setCollapsed]);

  // Thirty places to go would only get in the way of the one question being asked.
  if (pathname === '/onboarding') {
    return (
      <div className={styles.settingUp}>
        <LogoMark size={28} />
        <main id="content" className={styles.settingUpBody} tabIndex={-1}>
          <h1 className="sr-only">{titleForPath(pathname, portal)}</h1>
          {children}
        </main>
      </div>
    );
  }

  // A lesson has the screen to itself, and its own way out.
  if (pathname.startsWith('/learn/')) {
    return (
      <main id="content" className={styles.lesson} tabIndex={-1} data-ready={me ? '' : undefined}>
        <h1 className="sr-only">Lesson</h1>
        {children}
      </main>
    );
  }

  return (
    <div className={cn(styles.shell, collapsed && styles.shellCollapsed)} data-ready={me ? '' : undefined}>
      <a href="#content" className="skip-link">Skip to content</a>
      <Sidebar brand={brand} collapsed={collapsed} onToggle={toggle} />

      <div className={styles.main}>
        <header className={styles.topbar}>
          {/* Stands in for the sidebar, which is hidden on small screens. */}
          <Link href="/home" className={styles.mobileBrand} aria-label={`${APPS.student.name} home`}>
            <LogoMark size={22} />
          </Link>

          {/* Every page shows its own name below, so this is for whoever is listening instead of looking. */}
          <h1 className="sr-only">{titleForPath(pathname, portal)}</h1>
          <QuickFind />

          <div className={styles.topbarActions}>
            {plays && <GameHud />}
            <span className={styles.desktopOnlyWrap}>
              <ThemeToggle />
            </span>
            <NotificationBell />
          </div>
        </header>

        <main id="content" className={styles.content} tabIndex={-1}>
          {/*
           * Keyed by route, so every navigation hands the old page out and the
           * new one in as a view transition. The shell around it never moves —
           * only the content does, which is what keeps it from feeling jumpy.
           */}
          <ViewTransition key={pathname} enter="page-in" exit="page-out" default="none">
            <div className={styles.page}>
              {/* Pages wait for the account with grey boxes. When it does not come, this is said once, for all of them. */}
              <LoadProblem error={problem} />
              {children}
            </div>
          </ViewTransition>
        </main>
      </div>

      <BottomNav brand={brand} />

      {/* Announces a streak milestone once, without a modal or a guilt trip. */}
      {me && plays && <StreakAnnouncer />}
      <PushReconciler />
      <ScreenReporter />
      {me && <UnreadCounts userId={me.id} onMessagesPage={pathname.startsWith('/messages')} />}
    </div>
  );
}

function StreakAnnouncer() {
  const { checkIn } = useMe();
  if (!checkIn?.milestone) return null;

  return (
    <div className="sr-only" role="status" aria-live="polite">
      {`Streak milestone reached: ${checkIn.milestone} days.`}
    </div>
  );
}

/**
 * Keeps the counts in the corner right on a page that stays open. Messages adds
 * to its own as they arrive, because it knows which conversation is open.
 */
function UnreadCounts({ userId, onMessagesPage }: { userId: string; onMessagesPage: boolean }) {
  const { unreadMessages, setUnreadMessages, setUnread } = useMe();
  useRealtime(userChannel(userId), 'new-message', () => {
    if (!onMessagesPage) setUnreadMessages(unreadMessages + 1);
  });
  // Where nothing brings the news, both counts are asked for now and then.
  useNews(!useLiveLink(), async () => {
    const counts = await api.get<{ notifications: number; messages: number }>('/api/me/unread');
    setUnread(counts.notifications);
    setUnreadMessages(counts.messages);
    return false;
  }, NOW_AND_THEN);
  return null;
}
