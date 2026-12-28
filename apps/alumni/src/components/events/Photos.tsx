'use client';

import { useRef, useState } from 'react';
import { ImagePlus } from 'lucide-react';
import type { PhotoList, PhotoView } from '@campus/core/events/photos';
import { UPLOAD_KINDS } from '@campus/core/uploads/kinds';
import LoadProblem from '@campus/ui/LoadProblem';
import Button from '@campus/ui/Button';
import Dialog from '@campus/ui/Dialog';
import { Banner, Progress } from '@campus/ui/Display';
import { useToast } from '@campus/ui/Toast';
import { api, errorMessage } from '@campus/ui/client/api';
import { useAction, useApiQuery } from '@campus/ui/client/hooks';
import { useButtonAction } from '@campus/ui/client/useButtonAction';
import { sendFile } from '@campus/ui/client/upload';
import appStyles from '@/app/(app)/app.module.css';
import styles from './events.module.css';

const AT_ONCE = 20;

export default function Photos({ eventId }: { eventId: string }) {
  const path = `/api/events/${eventId}/photos`;
  const toast = useToast();
  const picker = useRef<HTMLInputElement>(null);
  const { data, error, refetch, mutate } = useApiQuery<PhotoList>(path);
  const [open, setOpen] = useState<PhotoView | null>(null);
  const [sending, setSending] = useState<{ done: number; of: number } | null>(null);
  const [problems, setProblems] = useState<string[]>([]);

  const more = useButtonAction(async () => {
    const next = await api.get<PhotoList>(path, { before: String(data!.next) });
    mutate((current) => ({ ...next, photos: [...current.photos, ...next.photos] }));
  });

  const add = async (chosen: File[]) => {
    const files = chosen.slice(0, AT_ONCE);
    const wrong = chosen.length > AT_ONCE ? [`Only the first ${AT_ONCE} were sent. Add the rest after.`] : [];
    // One after another: a phone on hotel wifi gets further that way.
    for (const [index, file] of files.entries()) {
      setSending({ done: index, of: files.length });
      try {
        await api.post(path, { upload: await sendFile('photo', file) });
      } catch (caught) {
        wrong.push(`${file.name}: ${errorMessage(caught)}`);
      }
    }
    setSending(null);
    setProblems(wrong);
    refetch();
  };

  const act = useAction(async (photo: PhotoView) => {
    if (photo.canRemove) await api.delete(path, { id: photo.id });
    else await api.patch(path, { id: photo.id });
    mutate((current) => ({ ...current, photos: current.photos.filter((each) => each.id !== photo.id) }));
    setOpen(null);
    toast.success(photo.canRemove ? 'Deleted' : 'Taken down', photo.canRemove ? undefined : 'Nobody can see it now. The organisers will look at it.');
  });

  if (!data && !error) return <div className="skeleton" style={{ height: 180 }} />;
  if (data && !data.canAdd && data.photos.length === 0) return null;
  return (
    <section className={appStyles.card} aria-labelledby="photos">
      <div className={appStyles.cardHead}>
        <h2 id="photos" className={appStyles.section}>Photos</h2>
        {data?.canAdd && (
          <>
            <input ref={picker} type="file" multiple hidden accept={UPLOAD_KINDS.photo.formats.map((format) => `.${format}`).join(',')} aria-label="Choose photos" onChange={(event) => { const files = [...(event.target.files ?? [])]; event.target.value = ''; if (files.length) void add(files); }} />
            <Button size="sm" variant="secondary" icon={<ImagePlus size={15} />} disabled={sending !== null} onClick={() => picker.current?.click()}>Add photos</Button>
          </>
        )}
      </div>
      <LoadProblem error={error} />
      {sending && <div role="status"><p className={appStyles.hint}>Sending {sending.done + 1} of {sending.of}</p><Progress value={sending.done} max={sending.of} label="Photos sent" /></div>}
      {problems.length > 0 && <Banner variant="warning" title="Some did not go">{problems.map((problem) => <p key={problem}>{problem}</p>)}</Banner>}
      {data?.photos.length === 0 && <p className={appStyles.hint}>Were you there? Add the first one. Everyone this event was open to can see them.</p>}
      <div className={styles.photos}>
        {data?.photos.map((photo, index) => (
          <button key={photo.id} type="button" className={styles.photo} onClick={() => setOpen(photo)} aria-label={`Photo ${index + 1}, from ${photo.by || 'someone who has left'}`}>
            {/* eslint-disable-next-line @next/next/no-img-element -- already resized by the file store, and signed */}
            <img src={photo.small} alt="" loading="lazy" decoding="async" />
          </button>
        ))}
      </div>
      {data?.next && <Button variant="secondary" loading={more.pending} onClick={() => more.run()}>Show more</Button>}
      {open && (
        <Dialog open wide onClose={() => setOpen(null)} title={open.by ? `From ${open.by}` : 'Photo'} footer={<Button variant={open.canRemove ? 'dangerGhost' : 'ghost'} loading={act.pending} onClick={() => act.run(open)}>{open.canRemove ? 'Delete this photo' : 'I am in this. Take it down'}</Button>}>
          {act.error && <Banner variant="danger">{act.error}</Banner>}
          {/* eslint-disable-next-line @next/next/no-img-element -- as above */}
          <img className={styles.big} src={open.large} alt={`Taken by ${open.by || 'someone who has left'}`} width={open.width} height={open.height} style={{ width: 'auto', height: 'auto' }} />
        </Dialog>
      )}
    </section>
  );
}
