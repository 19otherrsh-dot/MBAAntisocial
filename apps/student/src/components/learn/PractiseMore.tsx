'use client';

import Link from 'next/link';
import { Bot, CalendarClock, ChevronRight, Layers, RotateCcw, Speech, type LucideIcon } from 'lucide-react';
import { MISTAKES } from '@campus/core/lessons/names';
import { pluralise } from '@campus/core/utils';
import { usePortal } from '@/lib/client/portal';
import styles from './learn.module.css';

interface Way { href: string; icon: LucideIcon; title: string; hint: string; tone: string }

/** The other ways to practise. What they got wrong comes first, while there is any. */
export default function PractiseMore({ mistakes }: { mistakes: number }) {
  const { words } = usePortal();
  const ways: Way[] = [
    ...(mistakes > 0 ? [{ href: `/learn/${MISTAKES}`, icon: RotateCcw, title: 'Mistakes', hint: `${pluralise(mistakes, 'question')} to put right`, tone: 'rose' }] : []),
    { href: '/cards', icon: Layers, title: 'Flashcards', hint: 'They come back before you forget', tone: 'amber' },
    { href: '/ai-interview', icon: Bot, title: words.aiPractice, hint: 'Warm up out loud, on your own', tone: 'blue' },
    { href: '/sessions', icon: CalendarClock, title: words.mocks, hint: words.mocksHint, tone: 'violet' },
    { href: '/practice', icon: Speech, title: 'Group practice', hint: 'Against a clock, with classmates', tone: 'teal' },
  ];
  return (
    <section aria-labelledby="practise-more" className={styles.ways}>
      <h2 id="practise-more" className={styles.waysTitle}>More ways to practise</h2>
      {ways.map(({ href, icon: Icon, title, hint, tone }) => (
        <Link key={href} href={href} className={styles.way}>
          <span className={styles.wayIcon} style={{ background: `var(--${tone}-soft)`, color: `var(--${tone}-text)` }}><Icon size={20} aria-hidden /></span>
          <span className={styles.wayText}><strong>{title}</strong><span>{hint}</span></span>
          <ChevronRight size={18} aria-hidden />
        </Link>
      ))}
    </section>
  );
}
