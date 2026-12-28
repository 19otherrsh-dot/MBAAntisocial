'use client';

import Link from 'next/link';
import { ArrowRight, CalendarRange } from 'lucide-react';
import { Chip } from '@campus/ui/Display';
import { pluralise } from '@campus/core/utils';
import styles from '@/app/(app)/app.module.css';
import PlanList from './PlanList';
import type { SeasonOverview } from './types';
import seasonStyles from './season.module.css';

/** Placement season on the home page: the count, and today's plan. */
export default function SeasonPanel({ overview }: { overview: SeasonOverview }) {
  const { season, phase, plan, visits } = overview;
  if (!season || phase.state === 'off') return null;
  const coming = visits.filter((visit) => !visit.cancelled).length;

  return (
    <section id="season" className={styles.panel} style={{ scrollMarginTop: 'calc(var(--topbar-h) + var(--s-4))' }} aria-label="Season">
      <div className={styles.panelHead}>
        <h3 className={styles.panelTitle}>
          <CalendarRange size={16} style={{ color: 'var(--violet)' }} />
          Today’s plan
        </h3>
        <Link href="/season" className={styles.panelLink}>
          {coming > 0 ? `${pluralise(coming, 'visit')} this week` : 'Season'} <ArrowRight size={12} />
        </Link>
      </div>
      <p className={seasonStyles.panelNote}>
        <Chip tone="amber">
          {phase.state === 'countdown' ? `${pluralise(phase.days, 'day')} to ${season.name}` : `Day ${phase.day} of ${season.name}`}
        </Chip>
      </p>
      <PlanList plan={plan} />
    </section>
  );
}
