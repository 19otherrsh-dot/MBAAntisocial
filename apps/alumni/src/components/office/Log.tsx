'use client';

import { useState } from 'react';
import { Download, ScrollText } from 'lucide-react';
import { formatDateTime } from '@campus/core/utils';
import LoadProblem from '@campus/ui/LoadProblem';
import Button from '@campus/ui/Button';
import ButtonLink from '@campus/ui/ButtonLink';
import { EmptyState } from '@campus/ui/Display';
import { Select } from '@campus/ui/Field';
import { api } from '@campus/ui/client/api';
import { useApiQuery } from '@campus/ui/client/hooks';
import { useButtonAction } from '@campus/ui/client/useButtonAction';
import { OFFICE_ACTION_LABELS } from '@campus/core/alumni/audit-labels';
import styles from '@/app/(app)/app.module.css';
import Head from './Head';

type Action = keyof typeof OFFICE_ACTION_LABELS;
interface Entries {
  entries: Array<{ _id: string; action: Action; actorName: string; targetLabel?: string; createdAt: string }>;
  pagination: { page: number; hasMore: boolean };
}

export default function Log() {
  const [action, setAction] = useState('');
  const { data, error, mutate } = useApiQuery<Entries>('/api/office/audit', { action });
  const more = useButtonAction(async () => {
    const next = await api.get<Entries>('/api/office/audit', { action, page: data!.pagination.page + 1 });
    mutate((current) => ({ entries: [...current.entries, ...next.entries], pagination: next.pagination }));
  });
  return (
    <>
      <Head title="Activity" body="Who did what. It cannot be edited or deleted.">
        <ButtonLink plain href="/api/office/audit?format=csv" download variant="secondary" icon={<Download size={16} />}>Download</ButtonLink>
      </Head>
      <div className={styles.stack}>
        <div style={{ maxWidth: 280 }}><Select label="Show" value={action} onChange={(event) => setAction(event.target.value)} options={[{ value: '', label: 'Everything' }, ...Object.entries(OFFICE_ACTION_LABELS).map(([value, label]) => ({ value, label }))]} /></div>
        <LoadProblem error={error} />
        {!data && !error && <div className="skeleton" style={{ height: 320 }} />}
        {data?.entries.length === 0 && <EmptyState art={<ScrollText size={28} />} title="Nothing yet" />}
        {data && data.entries.length > 0 && (
          <div className={styles.tableWrap}>
            <table className={`${styles.table} ${styles.cards}`}>
              <thead><tr><th>What</th><th>About</th><th>Who</th><th>When</th></tr></thead>
              <tbody>
                {data.entries.map((entry) => (
                  <tr key={entry._id}><td><strong>{OFFICE_ACTION_LABELS[entry.action]}</strong></td><td>{entry.targetLabel}</td><td>{entry.actorName}</td><td>{formatDateTime(entry.createdAt)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data?.pagination.hasMore && <div className="row" style={{ justifyContent: 'center' }}><Button variant="secondary" loading={more.pending} onClick={() => more.run()}>Show more</Button></div>}
      </div>
    </>
  );
}
