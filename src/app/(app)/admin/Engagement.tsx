'use client';

import { useState } from 'react';
import { Stat, Banner } from '@/components/ui/Display';
import { useApiQuery } from '@/lib/client/hooks';
import { cn } from '@/lib/utils';
import type { Engagement as Data } from '@/lib/admin/engagement';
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

  if (error) return <Banner variant="danger">{error}</Banner>;
  if (loading || !data) return <div className="skeleton" style={{ height: 420 }} />;

  const peak = Math.max(1, ...data.weeks.map((week) => week.active));
  const latest = data.weeks.length - 1;

  return (
    <div className="stack gap-5">
      <div className={appStyles.statStrip}>
        <Stat value={data.members} label="Members" meta="students, seniors, alumni" />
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
          <>
            <div className={styles.columns} role="list" aria-label="People active each week">
              {data.weeks.map((week, index) => {
                const description = `Week from ${short(week.start)}: ${week.active} active, ${week.joined} joined`;
                return (
                  <div key={week.start} className={styles.column} role="listitem" tabIndex={0} aria-label={description}>
                    <span className={styles.tooltip} aria-hidden>
                      {description}
                    </span>
                    {/* Only the latest value is labelled; hover or the table gives the rest. */}
                    {index === latest && <span className={styles.columnValue}>{week.active}</span>}
                    <span className={styles.bar} style={{ height: `${(week.active / peak) * 85}%` }} />
                  </div>
                );
              })}
            </div>
            <div className={styles.axis} aria-hidden>
              {data.weeks.map((week, index) => (
                <span key={week.start}>{index === latest ? 'This week' : short(week.start)}</span>
              ))}
            </div>
          </>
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
