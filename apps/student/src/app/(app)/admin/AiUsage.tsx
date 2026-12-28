'use client';

import LoadProblem from '@campus/ui/LoadProblem';
import { Banner, Progress, Stat } from '@campus/ui/Display';
import { useApiQuery } from '@campus/ui/client/hooks';
import type { AiUsageReport } from '@campus/core/ai-usage/report';
import { formatDate, pluralise } from '@campus/core/utils';
import Columns from '@/components/charts/Columns';
import appStyles from '../app.module.css';
import styles from './engagement.module.css';

const FEATURE_LABEL: Record<AiUsageReport['features'][number]['feature'], string> = {
  interview: 'AI interviewer replies',
  debrief: 'Interview scorecards',
  cv_advice: 'CV advice',
  roast: 'Resume roasts',
};

const monthName = (key: string, style: 'short' | 'long') =>
  new Date(`${key}-15T12:00:00Z`).toLocaleDateString(undefined, { month: style });

/** What AI cost this campus this month, against its limit. Totals only. */
export default function AiUsage() {
  const { data, loading, error } = useApiQuery<AiUsageReport>('/api/admin/ai-usage');

  if (error) return <LoadProblem error={error} />;
  if (loading || !data) return <div className="skeleton" style={{ height: 420 }} />;

  const share = data.limit > 0 ? data.used / data.limit : 1;

  return (
    <div className="stack gap-5">
      {share >= 0.8 && (
        <Banner variant={share >= 1 ? 'danger' : 'warning'}>
          {share >= 1
            ? `This month’s allowance is used up. The AI features are paused until ${formatDate(data.resetsAt)}.`
            : `${Math.round(share * 100)}% of this month’s allowance is used. It resets on ${formatDate(data.resetsAt)}.`}
        </Banner>
      )}

      <div className={appStyles.statStrip}>
        <Stat value={data.used} label="Requests this month" meta={`of ${data.limit.toLocaleString('en-IN')} allowed`} />
        <Stat value={data.people} label="People using AI" meta="this month" />
        <Stat value={data.inputTokens} label="Tokens in" meta="what was sent to the model" />
        <Stat value={data.outputTokens} label="Tokens out" meta="what the model wrote" />
      </div>

      <section className={styles.panel} aria-labelledby="ai-allowance">
        <div className={styles.panelHead}>
          <h3 className={styles.panelTitle} id="ai-allowance">
            This month’s allowance
          </h3>
          <span className={styles.panelNote}>starts again on {formatDate(data.resetsAt)}</span>
        </div>
        <Progress value={data.used} max={data.limit} tone={share >= 1 ? 'rose' : share >= 0.8 ? 'amber' : undefined} label="Share of this month’s AI allowance used" />
      </section>

      <section className={styles.panel} aria-labelledby="ai-months">
        <div className={styles.panelHead}>
          <h3 className={styles.panelTitle} id="ai-months">
            Answered requests each month
          </h3>
        </div>
        <Columns
          label="Answered AI requests each month"
          points={data.months.map((month) => ({
            key: month.month,
            label: monthName(month.month, 'short'),
            value: month.calls,
            description: `${monthName(month.month, 'long')}: ${pluralise(month.calls, 'request')}`,
          }))}
        />
      </section>

      <section className={styles.panel} aria-labelledby="ai-features">
        <div className={styles.panelHead}>
          <h3 className={styles.panelTitle} id="ai-features">
            Where it goes
          </h3>
          <span className={styles.panelNote}>this month</span>
        </div>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Feature</th>
              <th>Requests</th>
              <th>People</th>
            </tr>
          </thead>
          <tbody>
            {data.features.map((row) => (
              <tr key={row.feature}>
                <td>{FEATURE_LABEL[row.feature]}</td>
                <td>{row.calls}</td>
                <td>{row.people}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className={styles.panelNote}>
          Counts only. Nothing anyone typed is kept, and this page never says who used what. The limits are set in the
          deployment’s settings.
        </p>
      </section>
    </div>
  );
}
