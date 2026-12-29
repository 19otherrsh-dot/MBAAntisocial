'use client';

import { useState } from 'react';
import LoadProblem from '@campus/ui/LoadProblem';
import { Stat } from '@campus/ui/Display';
import { useApiQuery } from '@campus/ui/client/hooks';
import { cn } from '@campus/core/utils';
import type { Engagement as Data } from '@/lib/admin/engagement';
import Columns from '@/components/charts/Columns';
import appStyles from '../app.module.css';
import styles from './engagement.module.css';

const short = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
const percent = (value: number) => `${Math.round(value * 100)}%`;

/**
 * Engagement for the institute: is the batch using it, do they come back, and
 * for what. Aggregates only — the page never shows one person's activity.
 */
export default function Engagement() {
  const { data, loading, error } = useApiQuery<Data>('/api/admin/engagement');
  const [asTable, setAsTable] = useState(false);

  if (error) return <LoadProblem error={error} />;
  if (loading || !data) return <div className="skeleton" style={{ height: 420 }} />;

  return (
    <div className="stack gap-5">
      <div className={appStyles.statStrip}>
        <Stat value={data.members} label="Members" meta={data.withAlumni ? 'students, seniors, alumni' : 'students and seniors'} />
        <Stat
          value={data.activeThisWeek}
          label="Active this week"
          meta={data.members ? `${percent(data.activeThisWeek / data.members)} of members` : undefined}
        />
        <Stat
          value={data.returningRate === null ? '—' : percent(data.returningRate)}
          label="Came back"
          meta="of last week's active people"
        />
        <Stat value={data.activeLast30Days} label="Active in 30 days" />
      </div>

      <section className={styles.panel} aria-labelledby="weekly-active">
        <div className={styles.panelHead}>
          <h3 className={styles.panelTitle} id="weekly-active">
            People active each week
          </h3>
          <button type="button" className={styles.linkButton} onClick={() => setAsTable(!asTable)}>
            {asTable ? 'Show as chart' : 'Show as table'}
          </button>
        </div>
        <p className={styles.panelNote}>Anyone who checked in or did anything, in each of the last eight weeks.</p>

        {asTable ? (
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Week from</th>
                <th>Active</th>
                <th>Joined</th>
              </tr>
            </thead>
            <tbody>
              {data.weeks.map((week) => (
                <tr key={week.start}>
                  <td>{short(week.start)}</td>
                  <td>{week.active}</td>
                  <td>{week.joined}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Columns
            label="People active each week"
            points={data.weeks.map((week, index) => ({
              key: week.start,
              label: index === data.weeks.length - 1 ? 'This week' : short(week.start),
              value: week.active,
              description: `Week from ${short(week.start)}: ${week.active} active, ${week.joined} joined`,
            }))}
          />
        )}
      </section>

      <section className={styles.panel} aria-labelledby="feature-use">
        <div className={styles.panelHead}>
          <h3 className={styles.panelTitle} id="feature-use">
            What people use
          </h3>
          <span className={styles.panelNote}>people in the last 30 days</span>
        </div>
        <ul className={styles.features}>
          {data.features.map((feature) => (
            <li key={feature.key} className={styles.feature} title={`${feature.actions} actions by ${feature.people} people`}>
              <span>{feature.label}</span>
              <span className={styles.track} aria-hidden>
                <span
                  className={cn(styles.fill)}
                  style={{ display: 'block', width: `${data.members ? (feature.people / data.members) * 100 : 0}%` }}
                />
              </span>
              <span className={styles.count}>
                {feature.people}
                <span className="sr-only"> people</span>
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
