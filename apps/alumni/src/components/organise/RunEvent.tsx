'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { RunView } from '@campus/core/events/manage';
import type { PhotoView } from '@campus/core/events/photos';
import { whenIs } from '@campus/core/events/when';
import { inRupees } from '@campus/core/payments/paise';
import LoadProblem from '@campus/ui/LoadProblem';
import Button from '@campus/ui/Button';
import ButtonLink from '@campus/ui/ButtonLink';
import { Banner, Chip, Segmented, Stat } from '@campus/ui/Display';
import { useToast } from '@campus/ui/Toast';
import { api } from '@campus/ui/client/api';
import { useAction, useApiQuery } from '@campus/ui/client/hooks';
import { useConfirm } from '@campus/ui/useConfirm';
import appStyles from '@/app/(app)/app.module.css';
import styles from '../events/events.module.css';
import Head from '../office/Head';
import EventForm from './EventForm';
import Guests from './Guests';
import { draftOf } from './form';
import { STATE } from './RunList';

type Section = 'people' | 'details';

export default function RunEvent({ id }: { id: string }) {
  const path = `/api/organise/events/${id}`;
  const { data: event, error, refetch } = useApiQuery<RunView>(path);
  const [section, setSection] = useState<Section>('people');
  const router = useRouter();
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const act = useAction(async (action: 'publish' | 'cancel' | 'delete') => {
    if (action === 'cancel' && !(await confirm({ title: 'Cancel this event?', body: 'Everyone with a booking is told, and everyone who paid gets all of it back. This cannot be undone.', confirmLabel: 'Cancel the event', destructive: true }))) return;
    if (action === 'delete') {
      if (!(await confirm({ title: 'Delete this draft?', body: 'Nobody has seen it yet.', confirmLabel: 'Delete', destructive: true }))) return;
      await api.delete(path);
      return router.push('/organise');
    }
    await api.post(path, { action });
    toast.success(action === 'publish' ? 'Published' : 'Cancelled', action === 'publish' ? 'People can book now.' : 'Everyone is being told.');
    refetch();
  });
  if (error) return <LoadProblem error={error} />;
  if (!event) return <div className="skeleton" style={{ height: 420 }} />;
  const over = new Date(event.endsAt) <= new Date();

  return (
    <>
      <Head title={event.title} body={[whenIs(event), event.venue].filter(Boolean).join(', ')}>
        <Chip tone={STATE[event.status].tone} size="lg">{STATE[event.status].label}</Chip>
        {event.status === 'draft' && event.canEdit && <Button loading={act.pending} onClick={() => act.run('publish')}>Publish</Button>}
        {event.status === 'published' && <ButtonLink href={`/events/${id}`} variant="secondary">See its page</ButtonLink>}
        {event.status === 'published' && !over && <ButtonLink plain href={`/door/${id}`}>Check people in</ButtonLink>}
      </Head>
      <div className={appStyles.stack}>
        {act.error && <Banner variant="danger">{act.error}</Banner>}
        {event.status !== 'draft' && (
          <div className={appStyles.stats}>
            <Stat value={event.coming} label="Coming" meta={`of ${event.capacity} places`} />
            <Stat value={event.waiting} label="Waiting" />
            {event.paid && <Stat value={event.paying} label="Paying now" />}
            <Stat value={event.inside} label="Came in" />
            {event.money && <Stat value={inRupees(event.money.taken - event.money.refunded)} label="Taken" meta={event.money.refunded ? `after ${inRupees(event.money.refunded)} refunded` : undefined} />}
          </div>
        )}
        <Hidden id={id} />
        {event.status !== 'draft' && event.canEdit && <Segmented<Section> ariaLabel="Section" value={section} onChange={setSection} options={[{ value: 'people', label: 'People' }, { value: 'details', label: 'Details' }]} />}
        {event.status !== 'draft' && (section === 'people' || !event.canEdit) && <Guests id={id} paid={event.paid} canRemove={event.status === 'published' && !over} onChanged={refetch} />}
        {event.canEdit && (event.status === 'draft' || section === 'details') && (
          <>
            <EventForm key={id} initial={draftOf(event)} label="Save" save={async (changed) => { await api.patch(path, changed); toast.success('Saved', event.status === 'published' ? 'If the time or place changed, everyone going is being told.' : undefined); refetch(); }} />
            {event.status === 'draft' ? <div><Button variant="dangerGhost" onClick={() => act.run('delete')}>Delete draft</Button></div> : !over && <div><Button variant="dangerGhost" onClick={() => act.run('cancel')}>Cancel event</Button></div>}
          </>
        )}
        {!event.canEdit && event.status !== 'cancelled' && <p className={appStyles.hint}>This one costs money, so the alumni office makes any changes. You can see who is coming and run the door.</p>}
      </div>
      {dialog}
    </>
  );
}

/** Photos someone in them asked to have taken down. Nothing at all when there are none. */
function Hidden({ id }: { id: string }) {
  const path = `/api/organise/events/${id}/photos`;
  const { data, error, mutate } = useApiQuery<{ photos: PhotoView[] }>(path);
  const decide = useAction(async (photo: string, keep: boolean) => {
    await api.post(path, { id: photo, keep });
    mutate(({ photos }) => ({ photos: photos.filter((each) => each.id !== photo) }));
  });
  // Someone may be waiting for theirs to come down, so not knowing is said.
  if (!data) return <LoadProblem error={error} />;
  if (data.photos.length === 0) return null;
  return (
    <section className={appStyles.card} aria-labelledby="hidden">
      <div>
        <h2 id="hidden" className={appStyles.section}>Photos someone wants taken down</h2>
        <p className={appStyles.hint}>Nobody else can see these. Unless you are sure it was a mistake, delete them.</p>
      </div>
      {decide.error && <Banner variant="danger">{decide.error}</Banner>}
      <div className={styles.photos}>
        {data.photos.map((photo) => (
          <div key={photo.id} className={appStyles.stack} style={{ gap: 'var(--s-1)' }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- resized and signed by the file store */}
            <img src={photo.small} alt={`From ${photo.by}`} style={{ width: '100%', aspectRatio: 1, objectFit: 'cover', borderRadius: 'var(--r-md)' }} />
            <Button size="sm" variant="danger" disabled={decide.pending} onClick={() => decide.run(photo.id, false)}>Delete</Button>
            <Button size="sm" variant="ghost" disabled={decide.pending} onClick={() => decide.run(photo.id, true)}>Put back</Button>
          </div>
        ))}
      </div>
    </section>
  );
}
