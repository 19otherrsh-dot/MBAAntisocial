'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Compass, Plus } from 'lucide-react';
import { pluralise } from '@campus/core/utils';
import LoadProblem from '@campus/ui/LoadProblem';
import Button from '@campus/ui/Button';
import Dialog from '@campus/ui/Dialog';
import { Banner, Chip, EmptyState } from '@campus/ui/Display';
import { Input, Select, Textarea } from '@campus/ui/Field';
import { useToast } from '@campus/ui/Toast';
import { useConfirm } from '@campus/ui/useConfirm';
import { api, errorMessage } from '@campus/ui/client/api';
import { useAction, useApiQuery } from '@campus/ui/client/hooks';
import { useViewer } from '@/lib/client/viewer';
import type { ChapterCard } from '@/lib/people/chapters';
import styles from '@/app/(app)/app.module.css';

const KIND = { city: 'City', industry: 'Industry', interest: 'Interest' } as const;

export default function Chapters() {
  const viewer = useViewer();
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const { data, error, refetch, mutate } = useApiQuery<{ chapters: ChapterCard[] }>('/api/chapters');
  const [busy, setBusy] = useState('');
  const [opening, setOpening] = useState(false);

  const attempt = async (id: string, work: () => Promise<void>) => {
    setBusy(id);
    try {
      await work();
    } catch (caught) {
      toast.error('That did not go through', errorMessage(caught));
    } finally {
      setBusy('');
    }
  };
  const toggle = (chapter: ChapterCard) => attempt(chapter.id, async () => {
    await api.post('/api/chapters', { id: chapter.id, joined: !chapter.joined });
    mutate(({ chapters }) => ({ chapters: chapters.map((entry) => (entry.id === chapter.id ? { ...entry, joined: !entry.joined, members: entry.members + (entry.joined ? -1 : 1) } : entry)) }));
  });
  const close = async (chapter: ChapterCard) => {
    if (!(await confirm({ title: `Close ${chapter.name}?`, body: 'It leaves this page and nobody can post to it. Opening one with the same name brings it back.', confirmLabel: 'Close it', destructive: true }))) return;
    await attempt(chapter.id, async () => {
      await api.delete('/api/office/chapters', { id: chapter.id });
      refetch();
    });
  };

  return (
    <>
      <div className={styles.head}>
        <div>
          <h1>Chapters</h1>
          <p>Smaller groups by city, industry or interest. Joining one adds its posts to your news.</p>
        </div>
        {viewer.isOffice && <Button icon={<Plus size={16} />} onClick={() => setOpening(true)}>Open a chapter</Button>}
      </div>
      <LoadProblem error={error} />
      {!data && !error && <div className={styles.people}>{[0, 1, 2].map((row) => <div key={row} className="skeleton" style={{ height: 130 }} />)}</div>}
      {data?.chapters.length === 0 && <EmptyState art={<Compass size={28} />} title="No chapters yet" body={viewer.isOffice ? 'Open the first one. A city with many alumni is a good start.' : 'Your alumni office opens them.'} />}
      <div className={styles.people}>
        {data?.chapters.map((chapter) => (
          <section key={chapter.id} className={styles.card} aria-label={chapter.name}>
            <div className={styles.cardHead}>
              <div>
                <h2 className={styles.section}><Link href={`/chapters/${chapter.id}`}>{chapter.name}</Link></h2>
                <p className={styles.hint}>{pluralise(chapter.members, 'member')}</p>
              </div>
              <span className="row gap-2">{chapter.leading && <Chip tone="teal">You lead this</Chip>}<Chip outline>{KIND[chapter.kind]}</Chip></span>
            </div>
            {chapter.about && <p className={styles.hint}>{chapter.about}</p>}
            <div className="row gap-2 wrap" style={{ marginTop: 'auto' }}>
              {viewer.isAlum && <Button size="sm" variant={chapter.joined ? 'secondary' : 'primary'} disabled={busy === chapter.id} aria-label={`${chapter.joined ? 'Leave' : 'Join'} ${chapter.name}`} onClick={() => toggle(chapter)}>{chapter.joined ? 'Leave' : 'Join'}</Button>}
              {viewer.isOffice && <Button size="sm" variant="ghost" disabled={busy === chapter.id} aria-label={`Close ${chapter.name}`} onClick={() => close(chapter)}>Close chapter</Button>}
            </div>
          </section>
        ))}
      </div>
      {opening && <OpenChapter onClose={() => setOpening(false)} onOpened={() => { setOpening(false); refetch(); }} />}
      {dialog}
    </>
  );
}

function OpenChapter({ onClose, onOpened }: { onClose: () => void; onOpened: () => void }) {
  const [chapter, setChapter] = useState({ name: '', kind: 'city', about: '' });
  const create = useAction(async () => {
    await api.post('/api/office/chapters', chapter);
    onOpened();
  });
  return (
    <Dialog open onClose={onClose} title="Open a chapter" footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={create.pending} disabled={chapter.name.trim().length < 2} onClick={() => create.run()}>Open it</Button></>}>
      {create.error && !create.fieldErrors.name && <Banner variant="danger">{create.error}</Banner>}
      <Input label="Name" placeholder="Pune" maxLength={80} value={chapter.name} onChange={(event) => setChapter({ ...chapter, name: event.target.value })} error={create.fieldErrors.name} />
      <Select label="Kind" value={chapter.kind} onChange={(event) => setChapter({ ...chapter, kind: event.target.value })} options={Object.entries(KIND).map(([value, label]) => ({ value, label }))} />
      <Textarea label="About" optional rows={2} maxLength={300} showCount value={chapter.about} onChange={(event) => setChapter({ ...chapter, about: event.target.value })} />
    </Dialog>
  );
}
