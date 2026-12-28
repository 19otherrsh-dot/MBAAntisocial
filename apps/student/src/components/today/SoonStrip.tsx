'use client';

import Link from 'next/link';
import { CalendarClock, CalendarRange, ChevronRight, Flag, ListChecks, TriangleAlert } from 'lucide-react';
import { useApiQuery, useNow } from '@campus/ui/client/hooks';
import { formatDateTime, pluralise } from '@campus/core/utils';
import { DAY_MS } from '@campus/core/time';
import { useViewer } from '@/components/layout/viewer';
import type { SeasonOverview } from '@/components/season/types';
import { useFirstSteps } from './FirstSteps';
import styles from '@/components/learn/learn.module.css';

interface Slot { _id: string; startAt: string; status: string; mentor: { name: string } }

/**
 * What cannot wait, in a line each: a deadline today or gone by, a session
 * within a day, the placement season, what a newcomer has left to do first,
 * and for a student who moderates, that something waits. Nothing pressing, or
 * no answer, and it is not there: the Today page says the rest.
 */
export default function SoonStrip() {
  const now = useNow();
  const { canModerate } = useViewer();
  const tasks = useApiQuery<{ summary: { overdue: number; dueToday: number } }>('/api/tasks', { includeCompleted: 'false' });
  const booked = useApiQuery<{ slots: Slot[] }>('/api/sessions', { view: 'bookings', limit: 5 });
  const { season, phase } = useApiQuery<SeasonOverview>('/api/season').data ?? {};
  const first = useFirstSteps().steps?.filter(({ done }) => !done).length ?? 0;
  const waiting = useApiQuery<{ reports: number; looks: number }>(canModerate ? '/api/campus/waiting' : null);

  const { overdue = 0, dueToday = 0 } = tasks.data?.summary ?? {};
  const next = (booked.data?.slots ?? []).find(({ status, startAt }) => { const wait = new Date(startAt).getTime() - now; return status === 'booked' && wait > 0 && wait < DAY_MS; });
  const toDecide = (waiting.data?.reports ?? 0) + (waiting.data?.looks ?? 0);
  const lines = [
    ...(next ? [{ href: '/sessions?view=bookings', icon: CalendarClock, tone: 'violet', text: `With ${next.mentor.name}, ${formatDateTime(next.startAt)}` }] : []),
    ...(overdue + dueToday > 0 ? [{ href: '/today', icon: TriangleAlert, tone: overdue > 0 ? 'rose' : 'amber', text: [overdue > 0 && `${overdue} overdue`, dueToday > 0 && `${dueToday} due today`].filter(Boolean).join(', ') }] : []),
    ...(season && phase && phase.state !== 'off' ? [{ href: '/today#season', icon: CalendarRange, tone: 'amber', text: phase.state === 'countdown' ? `${pluralise(phase.days, 'day')} to ${season.name}` : `${season.name}: day ${phase.day}` }] : []),
    ...(first > 0 ? [{ href: '/today', icon: ListChecks, tone: 'teal', text: `Start here: ${pluralise(first, 'thing')} to do first` }] : []),
    ...(toDecide > 0 ? [{ href: '/moderation', icon: Flag, tone: 'blue', text: `${pluralise(toDecide, 'report')} to answer` }] : []),
  ];
  if (lines.length === 0) return null;
  return (
    <div className={styles.soon}>
      {lines.map(({ href, icon: Icon, tone, text }) => (
        <Link key={href} href={href} className={styles.soonLine} style={{ background: `var(--${tone}-soft)`, color: `var(--${tone}-text)` }}><Icon size={17} aria-hidden /><span>{text}</span><ChevronRight size={16} aria-hidden /></Link>
      ))}
    </div>
  );
}
