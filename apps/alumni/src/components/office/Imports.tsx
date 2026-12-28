'use client';

import { useState } from 'react';
import { FileSpreadsheet } from 'lucide-react';
import { formatDateTime } from '@campus/core/utils';
import LoadProblem from '@campus/ui/LoadProblem';
import Button from '@campus/ui/Button';
import { Chip, EmptyState } from '@campus/ui/Display';
import { useApiQuery } from '@campus/ui/client/hooks';
import type { ImportSummary } from '@/lib/imports/service';
import styles from '@/app/(app)/app.module.css';
import Head from './Head';
import ImportRun from './ImportRun';
import ImportStart from './ImportStart';

const STATUS: Record<ImportSummary['status'], { label: string; tone?: 'teal' | 'amber' }> = {
  uploading: { label: 'Not finished', tone: 'amber' },
  checking: { label: 'Checking', tone: 'amber' },
  ready: { label: 'Ready to import', tone: 'amber' },
  importing: { label: 'Importing', tone: 'amber' },
  done: { label: 'Imported', tone: 'teal' },
  undoing: { label: 'Undoing', tone: 'amber' },
  undone: { label: 'Undone' },
};
const n = (value: number) => value.toLocaleString('en-IN');

export default function Imports() {
  const { data, error, refetch } = useApiQuery<{ imports: ImportSummary[] }>('/api/office/imports');
  const [chosen, setChosen] = useState<string | null>(null);
  // Whoever comes back lands on the import that is under way.
  const active = data?.imports.find((entry) => !['done', 'undone'].includes(entry.status));
  const showing = chosen ?? active?.id ?? null;
  const back = () => { setChosen(null); refetch(); };

  return (
    <>
      <Head title="Import" body="Upload the spreadsheet you have. You see what it would do before anything changes, and you can undo it for 30 days." />
      <LoadProblem error={error} />
      {!data && !error && <div className="skeleton" style={{ height: 260 }} />}
      {data && (showing ? <ImportRun key={showing} id={showing} onLeave={back} /> : <ImportStart onStarted={setChosen} />)}
      {data && !showing && (
        <section style={{ marginTop: 'var(--s-6)' }} aria-labelledby="earlier">
          <h2 id="earlier" className={styles.section} style={{ marginBottom: 'var(--s-3)' }}>Earlier imports</h2>
          {data.imports.length === 0 ? <EmptyState art={<FileSpreadsheet size={28} />} title="None yet" /> : (
            <div className={styles.tableWrap}>
              <table className={`${styles.table} ${styles.cards}`}>
                <thead><tr><th>File</th><th>When</th><th>Result</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
                <tbody>
                  {data.imports.map((entry) => (
                    <tr key={entry.id}>
                      <td><strong>{entry.fileName}</strong><div className="dim">{entry.by}</div></td>
                      <td>{formatDateTime(entry.at)}</td>
                      <td>{n(entry.counts.new)} added, {n(entry.counts.update)} updated</td>
                      <td><Chip tone={STATUS[entry.status].tone}>{STATUS[entry.status].label}</Chip></td>
                      <td><div className={styles.rowActions}><Button size="sm" variant="ghost" aria-label={`Open ${entry.fileName}`} onClick={() => setChosen(entry.id)}>Open</Button></div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </>
  );
}
