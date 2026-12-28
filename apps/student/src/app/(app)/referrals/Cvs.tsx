'use client';

import { useId } from 'react';
import Link from 'next/link';
import { Download, FileText, Trash2, Upload } from 'lucide-react';
import { formatDate, formatFileSize } from '@campus/core/utils';
import LoadProblem from '@campus/ui/LoadProblem';
import Button from '@campus/ui/Button';
import ButtonLink from '@campus/ui/ButtonLink';
import { Banner, EmptyState } from '@campus/ui/Display';
import { useToast } from '@campus/ui/Toast';
import { api, notifyMutation } from '@campus/ui/client/api';
import { useAction, useApiQuery } from '@campus/ui/client/hooks';
import { useConfirm } from '@campus/ui/useConfirm';
import styles from '../app.module.css';

export interface CvEntry {
  _id: string;
  name: string;
  size: number;
  createdAt: string;
}
export const useCvs = () => useApiQuery<{ cvs: CvEntry[] }>('/api/cvs');

/** Picks a PDF and sends it. A form of its own, because a file cannot travel as JSON. */
export function UploadCv({ onUploaded, variant = 'primary' }: { onUploaded: (cv: CvEntry) => void; variant?: 'primary' | 'secondary' }) {
  const id = useId();
  const upload = useAction(async (file: File) => {
    const form = new FormData();
    form.append('file', file);
    const response = await fetch('/api/cvs', { method: 'POST', body: form });
    const body = await response.json().catch(() => null);
    if (!response.ok) throw new Error(body?.error?.message ?? 'The upload failed. Try again.');
    notifyMutation();
    onUploaded(body.cv);
  });
  return (
    <div className="stack gap-2">
      <input
        id={id} type="file" accept="application/pdf,.pdf" className="sr-only" tabIndex={-1} aria-label="CV file, PDF"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void upload.run(file);
        }}
      />
      <div><Button size="sm" variant={variant} icon={<Upload size={15} />} loading={upload.pending} onClick={() => document.getElementById(id)?.click()}>Upload a CV</Button></div>
      {upload.error && <Banner variant="danger">{upload.error}</Banner>}
    </div>
  );
}

export default function Cvs() {
  const { data, error, refetch } = useCvs();
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  if (error) return <LoadProblem error={error} />;
  if (!data) return <div className="skeleton" style={{ height: 160 }} />;
  const remove = async (cv: CvEntry) => {
    if (!(await confirm({ title: `Delete ${cv.name}?`, body: 'Anyone you sent it to can no longer open it.', confirmLabel: 'Delete', destructive: true }))) return;
    await api.delete(`/api/cvs/${cv._id}`).then(() => { toast.success('Deleted'); refetch(); }, () => toast.error('Could not delete that'));
  };
  return (
    <section className={styles.settingsGroup} aria-labelledby="cvs">
      <div>
        <h3 id="cvs" className={styles.settingsTitle}>CVs you uploaded</h3>
        <p className={styles.settingsHint}>PDF, up to 2 MB, three at most. Only the alum you send one to can open it, and only until that request is over. You can also send a version from your <Link href="/cv" style={{ textDecoration: 'underline' }}>CV studio</Link>.</p>
      </div>
      {data.cvs.length === 0 && <EmptyState art={<FileText size={32} strokeWidth={1.4} />} title="No CVs yet" />}
      {data.cvs.map((cv) => (
        <div key={cv._id} className="row gap-3">
          <FileText size={18} aria-hidden />
          <div className="grow" style={{ minWidth: 0 }}>
            <div className="truncate">{cv.name}</div>
            <div className={styles.slotRole}>{formatFileSize(cv.size)}, added {formatDate(cv.createdAt)}</div>
          </div>
          <ButtonLink plain href={`/api/cvs/${cv._id}`} aria-label={`Download ${cv.name}`} size="sm" variant="ghost" icon={<Download size={15} />} />
          <Button size="sm" variant="ghost" icon={<Trash2 size={15} />} aria-label={`Delete ${cv.name}`} onClick={() => remove(cv)} />
        </div>
      ))}
      {data.cvs.length < 3 && <UploadCv onUploaded={() => { toast.success('Added'); refetch(); }} />}
      {dialog}
    </section>
  );
}
