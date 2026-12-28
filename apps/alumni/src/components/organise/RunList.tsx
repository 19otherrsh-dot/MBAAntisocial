'use client';

import { useState } from 'react';
import Link from 'next/link';
import { CalendarPlus, Plus } from 'lucide-react';
import type { RunList as Results } from '@campus/core/events/manage';
import { whenIs } from '@campus/core/events/when';
import LoadProblem from '@campus/ui/LoadProblem';
import Button from '@campus/ui/Button';
import ButtonLink from '@campus/ui/ButtonLink';
import { Chip, EmptyState, Segmented } from '@campus/ui/Display';
import { api } from '@campus/ui/client/api';
import { useApiQuery } from '@campus/ui/client/hooks';
import { useButtonAction } from '@campus/ui/client/useButtonAction';
import { useViewer } from '@/lib/client/viewer';
import appStyles from '@/app/(app)/app.module.css';
import { DateBlock } from '../events/EventCard';
import styles from '../events/events.module.css';
import Head from '../office/Head';

export const STATE = { draft: { label: 'Draft', tone: 'slate' }, published: { label: 'Published', tone: 'teal' }, cancelled: { label: 'Cancelled', tone: 'rose' } } as const;

export default function RunList() {
  const viewer = useViewer();
  const [when, setWhen] = useState<'ahead' | 'past'>('ahead');
  const { data, error, mutate } = useApiQuery<Results>('/api/organise/events', { when });
  const more = useButtonAction(async () => {
    const next = await api.get<Results>('/api/organise/events', { when, page: data!.pagination.page + 1 });
    mutate((current) => ({ events: [...current.events, ...next.events], pagination: next.pagination }));
  });
  return (
    <>
      <Head title="Run events" body={viewer.isOffice ? 'Everything your college and its chapters have planned.' : 'Events for the chapters you lead.'}>
        <ButtonLink href="/organise/new" icon={<Plus size={16} />}>New event</ButtonLink>
      </Head>
      <div className={appStyles.stack}>
        <Segmented ariaLabel="Which events" value={when} onChange={setWhen} options={[{ value: 'ahead', label: 'Coming up' }, { value: 'past', label: 'Past' }]} />
        <LoadProblem error={error} />
        {!data && !error && <div className="skeleton" style={{ height: 110 }} />}
        {data?.events.length === 0 && <EmptyState art={<CalendarPlus size={28} />} title={when === 'ahead' ? 'Nothing planned' : 'Nothing yet'} body="A draft is only seen by the people who run events, until you publish it." />}
        {data?.events.map((event) => (
          <Link key={event.id} href={`/organise/${event.id}`} className={styles.event}>
            <DateBlock at={event.startsAt} />
            <span className={styles.eventText}>
              <strong>{event.title}</strong>
              <span>{whenIs(event)}</span>
              <span className="row gap-2 wrap"><Chip tone={STATE[event.status].tone}>{STATE[event.status].label}</Chip>{event.chapter && <Chip outline>{event.chapter}</Chip>}<span>{event.taken} of {event.capacity} places taken</span></span>
            </span>
          </Link>
        ))}
        {data?.pagination.hasMore && <Button variant="secondary" loading={more.pending} onClick={() => more.run()}>Show more</Button>}
      </div>
    </>
  );
}
