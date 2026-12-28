'use client';

import type { SafeGroup, Shown } from '@/lib/readiness/protect';
import type { Readiness as Data, TrendPoint } from '@/lib/readiness/report';
import { cn, formatDate, pluralise } from '@campus/core/utils';
import LoadProblem from '@campus/ui/LoadProblem';
import { Banner } from '@campus/ui/Display';
import { useApiQuery } from '@campus/ui/client/hooks';
import styles from '../app.module.css';
import own from './readiness.module.css';

/** Words for figures that would point at someone. */
const say = (value: Shown): string => (typeof value === 'number' ? `${value}%` : value === 'few' ? 'Under 5 people' : value === 'most' ? 'All but a few' : 'Held back');
const height = (value: Shown): number => (typeof value === 'number' ? value : value === 'most' ? 97 : 3);

/** Is this batch ready? Shares of groups, and never a group small enough to name someone. */
export default function Readiness() {
  const { data, error } = useApiQuery<Data>('/api/campus/readiness');
  if (error) return <LoadProblem error={error} />;
  if (!data) return <div className="skeleton" style={{ height: 320 }} />;
  if (!data.report) return <Banner variant="info" title="Readiness">There are too few students here to show figures without pointing at someone. They appear once ten have joined.</Banner>;
  const { all, byYear, byTrack } = data.report;
  const steps = data.steps.slice(0, -1);
  const ready = data.steps.at(-1)!;
  return (
    <section className={styles.reportCard} aria-labelledby="readiness">
      <div>
        <h3 id="readiness" className={styles.reportCardTitle}>Ready to apply</h3>
        <p className={styles.reportCaption}>{pluralise(all.people, 'student')}. Worked out once a day.</p>
      </div>
      <div className={own.columns}>
        <div>
          <p className={own.big}>{say(all.shares[ready.id])}</p>
          <p className={styles.reportCaption}>{ready.label.toLowerCase().replace('has', 'have')}</p>
          <Trend points={data.trend} />
        </div>
        <dl className={own.bars}>
          {steps.map((step) => (
            <div key={step.id} style={{ display: 'contents' }}>
              <dt>{step.label}</dt>
              <dd className={own.value}>{say(all.shares[step.id])}</dd>
              <dd className={own.track} aria-hidden="true">{typeof all.shares[step.id] === 'number' || all.shares[step.id] === 'most' ? <div className={own.fill} style={{ width: `${height(all.shares[step.id])}%` }} /> : null}</dd>
            </div>
          ))}
        </dl>
      </div>
      <Groups title="By year" steps={data.steps} groups={byYear} />
      <Groups title="By the roles they are going for" steps={data.steps} groups={byTrack} />
      <p className={styles.reportCaption}>Groups under five are added together. Figures that would point at a few people are given in words. Some are held back: groups under ten, and any figure that would let you work out another.</p>
    </section>
  );
}

function Groups({ title, steps, groups }: { title: string; steps: Data['steps']; groups: SafeGroup[] }) {
  if (groups.length === 0) return null;
  return (
    <div className="stack gap-2">
      <h4 className={own.title}>{title}</h4>
      <div className={cn(own.scroll, 'scroll-fade')} tabIndex={0} role="region" aria-label={title}>
        <table className={own.table}>
          <thead><tr><th scope="col">Group</th><th scope="col">Students</th>{steps.map((step) => <th key={step.id} scope="col">{step.label}</th>)}</tr></thead>
          <tbody>{groups.map((group) => <tr key={group.key}><th scope="row">{group.label}</th><td>{group.people}</td>{steps.map((step) => <td key={step.id}>{say(group.shares[step.id])}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </div>
  );
}

/** One figure a week. Words, not a bar, on the weeks when a number would say too much. */
function Trend({ points }: { points: TrendPoint[] }) {
  if (points.length < 2) return <p className={styles.reportCaption}>A trend appears here after a week.</p>;
  return (
    <ol className={own.trend} aria-label="Ready, week by week">
      {points.map(({ day, value }) => (
        <li key={day} title={`${formatDate(day)}: ${say(value)}`}><span className="sr-only">{formatDate(day)}: {say(value)}</span><span aria-hidden="true" style={{ height: `${height(value)}%` }} className={typeof value === 'number' ? own.column : own.columnFaint} /></li>
      ))}
    </ol>
  );
}
