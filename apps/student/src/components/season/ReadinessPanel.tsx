import Link from 'next/link';
import { Check, Circle, Gauge } from 'lucide-react';
import { Progress } from '@campus/ui/Display';
import styles from '@/app/(app)/app.module.css';
import type { SeasonOverview } from './types';

/** What being ready comes down to, and how much of it this person has done. */
export default function ReadinessPanel({ steps }: { steps: NonNullable<SeasonOverview['readiness']> }) {
  const done = steps.filter((step) => step.done).length;
  return (
    <section className={styles.panel} aria-labelledby="ready">
      <div className={styles.panelHead}>
        <h3 className={styles.panelTitle} id="ready"><Gauge size={16} style={{ color: 'var(--blue)' }} />Are you ready?</h3>
        <span className={styles.sectionCount}>{done} of {steps.length}</span>
      </div>
      <div className={styles.panelBody}>
        <div style={{ padding: 'var(--s-2) var(--s-3) var(--s-3)' }}><Progress value={done} max={steps.length} label="Ready for placements" /></div>
        {steps.map((step) => (
          <Link key={step.id} href={step.href} className={styles.miniRow}>
            {step.done ? <Check size={16} style={{ color: 'var(--teal-text)' }} aria-hidden /> : <Circle size={16} style={{ color: 'var(--line-strong)' }} aria-hidden />}
            <span className={styles.miniTitle}>{step.label}{step.done && <span className="sr-only"> (done)</span>}</span>
          </Link>
        ))}
        <p className={styles.miniEmpty}>Only you see this. Your placement office sees how many people have done each, never who.</p>
      </div>
    </section>
  );
}
