import type { LucideIcon } from 'lucide-react';
import type { Tone } from '@campus/core/constants';
import { cn } from '@campus/core/utils';
import styles from './landing.module.css';

export interface Point {
  icon: LucideIcon;
  tone: Tone;
  title: string;
  body: string;
}

export function Section({ id, title, body, children }: { id: string; title: string; body?: string; children: React.ReactNode }) {
  return (
    <section className={styles.section} aria-labelledby={id}>
      <div className={styles.sectionHead}>
        <h2 id={id} className={styles.sectionTitle}>{title}</h2>
        {body && <p className={styles.sectionBody}>{body}</p>}
      </div>
      {children}
    </section>
  );
}

export function Points({ points, wide }: { points: readonly Point[]; wide?: boolean }) {
  return (
    <div className={cn(styles.grid, wide && styles.gridWide)}>
      {points.map(({ icon: Icon, tone, title, body }) => (
        <article key={title} className={styles.featureCard}>
          <span className={styles.featureIcon} style={{ background: `var(--${tone}-soft)`, color: `var(--${tone}-text)` }}><Icon size={19} /></span>
          <h3 className={styles.featureTitle}>{title}</h3>
          <p className={styles.featureBody}>{body}</p>
        </article>
      ))}
    </div>
  );
}
