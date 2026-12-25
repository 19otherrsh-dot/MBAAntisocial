'use client';

import { use, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Download, Trash2 } from 'lucide-react';
import { SECTION_META, type CvVersionInput } from '@campus/core/cv/content';
import { labelOf } from '@campus/core/cv/format';
import type { RoleTrack } from '@campus/core/constants';
import Button from '@campus/ui/Button';
import ButtonLink from '@campus/ui/ButtonLink';
import { Banner, EmptyState } from '@campus/ui/Display';
import { Input, Select } from '@campus/ui/Field';
import { useToast } from '@campus/ui/Toast';
import { api, errorMessage } from '@campus/ui/client/api';
import { useAction } from '@campus/ui/client/hooks';
import { useConfirm } from '@campus/ui/useConfirm';
import page from '../../app.module.css';
import JobMatch from '../JobMatch';
import Review from '../Review';
import { useTrackOptions } from '../VersionDialog';
import styles from '../cv.module.css';
import { useCv, type CvData, type CvVersion } from '../useCv';

type Saved = Pick<CvData, 'content' | 'revision' | 'versions'>;

export default function VersionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data, error, mutate } = useCv();
  if (error) return <Banner variant="danger">{error}</Banner>;
  if (!data) return <div className="skeleton" style={{ height: 480 }} />;
  const version = data.versions.find((entry) => entry._id === id);
  if (!version) return <EmptyState title="That version does not exist" action={<ButtonLink href="/cv?view=versions">See your versions</ButtonLink>} />;
  return <Version data={data} version={version} onSaved={(saved) => mutate((current) => ({ ...current, ...saved }))} />;
}

function Version({ data, version, onSaved }: { data: CvData; version: CvVersion; onSaved: (saved: Saved) => void }) {
  const router = useRouter();
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const stored: CvVersionInput = { name: version.name, track: version.track, headline: version.headline, leftOut: version.leftOut };
  const [form, setForm] = useState(stored);
  const trackOptions = useTrackOptions(form.track);
  const changed = JSON.stringify(form) !== JSON.stringify(stored);
  const save = useAction(async () => {
    const saved = await api.patch<Saved>(`/api/cv/versions/${version._id}`, form);
    onSaved(saved);
    setForm(({ leftOut, ...rest }) => ({ ...rest, leftOut }));
    toast.success('Saved');
  });
  const out = new Set(form.leftOut);
  const toggle = (id: string) => setForm({ ...form, leftOut: out.has(id) ? form.leftOut.filter((each) => each !== id) : [...form.leftOut, id] });
  const remove = async () => {
    if (!(await confirm({ title: `Delete ${version.name}?`, body: 'What you wrote stays in your CV. Copies already sent with a referral request are not affected.', confirmLabel: 'Delete', destructive: true }))) return;
    await api.delete(`/api/cv/versions/${version._id}`).then(() => router.push('/cv?view=versions'), (caught) => toast.error('Not deleted', errorMessage(caught)));
  };

  return (
    <>
      <div className={page.pageHead}>
        <div>
          <Link href="/cv?view=versions" className={page.panelLink}><ArrowLeft size={13} /> Versions</Link>
          <h2 className={page.pageTitle}>{version.name}</h2>
        </div>
        <div className="row gap-2 wrap">
          {data.versions.length > 1 && <Button variant="ghost" icon={<Trash2 size={15} />} onClick={remove}>Delete</Button>}
          {changed ? <Button variant="secondary" icon={<Download size={15} />} disabled title="Save first">Download PDF</Button>
            : <ButtonLink plain href={`/api/cv/versions/${version._id}/pdf`} variant="secondary" icon={<Download size={15} />}>Download PDF</ButtonLink>}
          <Button onClick={() => save.run()} loading={save.pending} disabled={!changed}>Save</Button>
        </div>
      </div>
      {save.error && Object.keys(save.fieldErrors).length === 0 && <Banner variant="danger">{save.error}</Banner>}
      <div className={styles.columns}>
        <div className="stack gap-4">
          <section className={styles.section} aria-label="About this version">
            <div className={styles.fields}>
              <Input label="Name" maxLength={40} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} error={save.fieldErrors.name} />
              <Select label="For which roles" value={form.track ?? ''} onChange={(event) => setForm({ ...form, track: (event.target.value || null) as RoleTrack | null })} options={trackOptions} />
            </div>
            <Input label="One line under your name" optional maxLength={160} placeholder="What you are, and where you are going" value={form.headline} onChange={(event) => setForm({ ...form, headline: event.target.value })} error={save.fieldErrors.headline} />
          </section>
          <section className={styles.section} aria-labelledby="on-it">
            <div>
              <h3 className={styles.title} id="on-it">What is on it</h3>
              <p className={styles.note}>Untick what this kind of job does not need. To change the words, <Link href="/cv" style={{ textDecoration: 'underline' }}>edit your CV</Link>.</p>
            </div>
            {data.content.entries.length === 0 && <p className={styles.note}>Your CV is empty.</p>}
            {data.format.sections.map((section) => {
              const own = data.content.entries.filter((entry) => entry.section === section.id);
              return own.length > 0 && (
                <fieldset key={section.id}>
                  <legend className={styles.entryTitle}>{labelOf(section)}</legend>
                  {own.map((entry) => (
                    <div key={entry.id}>
                      <label className={styles.pick}><input type="checkbox" checked={!out.has(entry.id)} onChange={() => toggle(entry.id)} /><span className={out.has(entry.id) ? styles.off : undefined}>{[entry.title, entry.org].filter(Boolean).join(', ')}</span></label>
                      {!out.has(entry.id) && SECTION_META[section.id].bullets && entry.bullets.map((bullet) => (
                        <label key={bullet.id} className={`${styles.pick} ${styles.pickPoint}`}><input type="checkbox" checked={!out.has(bullet.id)} onChange={() => toggle(bullet.id)} /><span className={out.has(bullet.id) ? styles.off : undefined}>{bullet.text}</span></label>
                      ))}
                    </div>
                  ))}
                </fieldset>
              );
            })}
          </section>
        </div>
        <div className="stack gap-4">
          <Review key={version.updatedAt} id={version._id} stale={changed} />
          <JobMatch id={version._id} stale={changed} />
        </div>
      </div>
      {dialog}
    </>
  );
}
