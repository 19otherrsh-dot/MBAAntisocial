'use client';

import { useState } from 'react';
import { Check, EyeOff, UserX } from 'lucide-react';
import Button from '@campus/ui/Button';
import { Chip, EmptyState } from '@campus/ui/Display';
import LoadProblem from '@campus/ui/LoadProblem';
import Looks from '@campus/ui/moderation/Looks';
import ShowMore from '@campus/ui/ShowMore';
import { useToast } from '@campus/ui/Toast';
import { nextPage, useApiQuery } from '@campus/ui/client/hooks';
import { REPORT_REASON_META } from '@campus/core/constants';
import type { Resolution } from '@campus/core/models/Report';
import { cn, pluralise, timeAgo } from '@campus/core/utils';
import type { openCases } from '@/lib/moderation/queue';
import appStyles from '../app.module.css';
import DecideDialog from './DecideDialog';
import styles from './moderation.module.css';
import { TARGET_LABEL } from './words';

type Page = Awaited<ReturnType<typeof openCases>>;
type Case = Page['reports'][number];

/** What is waiting for a moderator: people who asked for a second look first, since they have waited longest. */
export default function Queue() {
  return <><Looks /><Reported /></>;
}

function Reported() {
  const { data, error, refetch, mutate } = useApiQuery<Page>('/api/reports');
  const [deciding, setDeciding] = useState<{ item: Case; decision: Resolution } | null>(null);
  const toast = useToast();

  if (!data) return error ? <LoadProblem error={error} /> : <div className="skeleton" style={{ height: 240 }} />;
  if (data.reports.length === 0) {
    return <EmptyState art={<Check size={40} strokeWidth={1.4} />} title="No reports waiting" body="Reports from your campus land here as they come in." />;
  }
  return (
    <>
      <div className={appStyles.cardList}>
        {data.reports.map((item) => <CaseCard key={item._id} item={item} onDecide={(decision) => setDeciding({ item, decision })} />)}
      </div>
      <ShowMore {...nextPage('/api/reports', {}, { data, mutate }, 'reports')} />
      {deciding && (
        <DecideDialog
          reportId={deciding.item._id}
          decision={deciding.decision}
          onClose={() => setDeciding(null)}
          onDone={() => {
            toast.success('Decided', deciding.item.count > 1 ? `All ${deciding.item.count} people who reported it have been told.` : 'Whoever reported it has been told.');
            setDeciding(null);
            refetch();
          }}
        />
      )}
    </>
  );
}

function CaseCard({ item, onDecide }: { item: Case; onDecide: (decision: Resolution) => void }) {
  const { targetType, preview, count, reports } = item;
  const more = count - reports.length;
  return (
    <article className={styles.case} aria-label={[TARGET_LABEL[targetType], preview.subject].filter(Boolean).join(', ')}>
      <div className={styles.head}>
        <Chip outline>{TARGET_LABEL[targetType]}</Chip>
        {preview.subject && <strong>{preview.subject}</strong>}
        {preview.held && <Chip tone="amber">Out of sight until you decide</Chip>}
      </div>
      <p className={cn(styles.words, !preview.available && styles.gone)}>{preview.text}</p>

      <div className={styles.told}>
        <span className={styles.tally}>{count === 1 ? 'Reported once' : `Reported by ${count} people`}</span>
        {reports.map((report) => (
          <p key={`${report.reporter._id}-${report.createdAt}`} className={styles.report}>
            <strong>{REPORT_REASON_META[report.reason].label}</strong>
            {report.detail && <>: <q>{report.detail}</q></>} · {report.reporter.name}, {timeAgo(report.createdAt)}
          </p>
        ))}
        {more > 0 && <p className={styles.report}>And {pluralise(more, 'more person', 'more people')}.</p>}
      </div>

      <div className={styles.actions}>
        {targetType === 'user' ? (
          <Button size="sm" variant="danger" icon={<UserX size={14} />} disabled={!preview.available} onClick={() => onDecide('suspend_user')}>Suspend account</Button>
        ) : targetType === 'ai' ? null : (
          <Button size="sm" variant="danger" icon={<EyeOff size={14} />} disabled={!preview.available} onClick={() => onDecide('hide_content')}>Hide it</Button>
        )}
        <Button size="sm" variant="secondary" onClick={() => onDecide('dismiss')}>{preview.available ? 'Leave it' : 'Close this'}</Button>
        {targetType === 'ai' && <span className={styles.report}>Only they saw it. If it is serious, tell the people who run the app.</span>}
      </div>
    </article>
  );
}
