'use client';

import { useState } from 'react';
import Link from 'next/link';
import { CalendarDays } from 'lucide-react';
import type { EventCard as Card } from '@campus/core/events/read';
import LoadProblem from '@campus/ui/LoadProblem';
import Button from '@campus/ui/Button';
import ButtonLink from '@campus/ui/ButtonLink';
import { EmptyState, Segmented } from '@campus/ui/Display';
import { api } from '@campus/ui/client/api';
import { useApiQuery } from '@campus/ui/client/hooks';
import { useButtonAction } from '@campus/ui/client/useButtonAction';
import { useViewer } from '@/lib/client/viewer';
import appStyles from '@/app/(app)/app.module.css';
import EventCard from './EventCard';

type When = 'ahead' | 'mine' | 'past';
interface Results {
  events: Card[];
  pagination: { page: number; hasMore: boolean };
}
const EMPTY: Record<When, { title: string; body: string }> = {
  ahead: { title: 'Nothing coming up yet', body: 'Events from your college, batch and chapters appear here.' },
  mine: { title: 'You have not booked anything', body: 'What you book shows up here, with your tickets.' },
  past: { title: 'No past events', body: 'Photos from events end up here.' },
};

export default function Events() {
  const viewer = useViewer();
  const [when, setWhen] = useState<When>('ahead');
  const { data, error, mutate } = useApiQuery<Results>('/api/events', { when });
  const more = useButtonAction(async () => {
    const next = await api.get<Results>('/api/events', { when, page: data!.pagination.page + 1 });
    mutate((current) => ({ events: [...current.events, ...next.events], pagination: next.pagination }));
  });
  return (
    <>
      <div className={appStyles.head}>
        <div>
          <h1>Events</h1>
          <p>Reunions, meetups and talks from {viewer.college}, your batch and your chapters.</p>
        </div>
        {viewer.canOrganise && <ButtonLink href="/organise" variant="secondary">Run events</ButtonLink>}
      </div>
      <div className={appStyles.stack}>
        <Segmented ariaLabel="Which events" value={when} onChange={setWhen} options={[{ value: 'ahead', label: 'Coming up' }, { value: 'mine', label: 'Yours' }, { value: 'past', label: 'Past' }]} />
        <LoadProblem error={error} />
        {!data && !error && [0, 1, 2].map((row) => <div key={row} className="skeleton" style={{ height: 110 }} />)}
        {data?.events.length === 0 && <EmptyState art={<CalendarDays size={28} />} {...EMPTY[when]} />}
        {data?.events.map((event) => <EventCard key={event.id} event={event} past={when === 'past'} />)}
        {data?.pagination.hasMore && <Button variant="secondary" loading={more.pending} onClick={() => more.run()}>Show more</Button>}
      </div>
    </>
  );
}

/** The next few, beside the news. Nothing at all when there are none. */
export function ComingUp() {
  const { data } = useApiQuery<Results>('/api/events', { when: 'ahead', limit: 3 });
  if (!data?.events.length) return null;
  return (
    <section className={appStyles.stack} aria-labelledby="coming-up">
      <div className={appStyles.cardHead}>
        <h2 id="coming-up" className={appStyles.section}>Coming up</h2>
        <Link href="/events" className={appStyles.postLink}>All events</Link>
      </div>
      {data.events.map((event) => <EventCard key={event.id} event={event} />)}
    </section>
  );
}
