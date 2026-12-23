'use client';

import { useEffect, useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import { cn } from '@campus/core/utils';
import Button from '@campus/ui/Button';
import { Banner, Progress } from '@campus/ui/Display';
import { api, errorMessage } from '@campus/ui/client/api';
import { ACCEPTED, readFile } from '@/lib/imports/read-file';
import { CHUNK } from '@/lib/imports/limits';
import styles from '@/app/(app)/app.module.css';

const RETRIES = 4;

/** A patchy connection should cost a pause, not the whole upload. Rows sent twice are stored once. */
async function sendRows(id: string, from: number, rows: string[][]): Promise<void> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await api.post(`/api/office/imports/${id}/rows`, { from, rows });
    } catch (caught) {
      const status = (caught as { status?: number }).status;
      // The server understood and said no: asking again will not change its mind.
      if ((status && status >= 400 && status < 500) || attempt >= RETRIES) throw caught;
      await new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** attempt));
    }
  }
}

export default function ImportStart({ onStarted }: { onStarted: (id: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [problem, setProblem] = useState('');
  const [sending, setSending] = useState<{ name: string; done: number; total: number } | null>(null);

  useEffect(() => {
    if (!sending) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [sending]);

  const upload = async (file: File) => {
    setProblem('');
    setSending({ name: file.name, done: 0, total: 0 });
    let id = '';
    try {
      const { headers, rows } = await readFile(file);
      ({ id } = await api.post<{ id: string }>('/api/office/imports', { fileName: file.name, headers, rowCount: rows.length }));
      for (let from = 0; from < rows.length; from += CHUNK) {
        await sendRows(id, from, rows.slice(from, from + CHUNK));
        setSending({ name: file.name, done: Math.min(from + CHUNK, rows.length), total: rows.length });
      }
      onStarted(id);
    } catch (caught) {
      setProblem(caught instanceof Error && !('status' in caught) ? caught.message : errorMessage(caught));
      // Half a file is no use, and would stop the next try.
      if (id) await api.delete(`/api/office/imports/${id}`).catch(() => {});
    } finally {
      setSending(null);
      if (input.current) input.current.value = '';
    }
  };

  if (sending) {
    return (
      <section className={styles.card} aria-live="polite">
        <h2 className={styles.section}>{sending.total ? `Uploading ${sending.name}` : `Reading ${sending.name}`}</h2>
        <Progress value={sending.done} max={sending.total || 1} label="Upload" />
        <p className={styles.hint}>{sending.total ? `${sending.done.toLocaleString('en-IN')} of ${sending.total.toLocaleString('en-IN')} rows. Keep this page open.` : 'This happens on your own computer.'}</p>
      </section>
    );
  }
  return (
    <div className={styles.stack}>
      {problem && <Banner variant="danger">{problem}</Banner>}
      <div
        className={cn(styles.drop, over && styles.dropOver)}
        onDragOver={(event) => { event.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => { event.preventDefault(); setOver(false); const file = event.dataTransfer.files[0]; if (file) void upload(file); }}
      >
        <Upload size={28} aria-hidden />
        <h2 className={styles.section}>Drop your spreadsheet here</h2>
        <p className={styles.hint} style={{ maxWidth: '54ch' }}>Excel (.xlsx) or CSV, up to 1,00,000 rows. It needs a name and a graduating year for each person. An email lets people join on their own.</p>
        <Button onClick={() => input.current?.click()}>Choose a file</Button>
        <input ref={input} type="file" accept={ACCEPTED} hidden aria-label="Spreadsheet" onChange={(event) => { const file = event.target.files?.[0]; if (file) void upload(file); }} />
      </div>
    </div>
  );
}
