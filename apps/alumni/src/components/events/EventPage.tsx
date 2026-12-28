'use client';

import type { EventView } from '@campus/core/events/read';
import { whenIs } from '@campus/core/events/when';
import { formatDateTime } from '@campus/core/utils';
import LoadProblem from '@campus/ui/LoadProblem';
import { Banner, Chip } from '@campus/ui/Display';
import { useApiQuery } from '@campus/ui/client/hooks';
import appStyles from '@/app/(app)/app.module.css';
import Book from './Book';
import Booking from './Booking';
import Photos from './Photos';
import styles from './events.module.css';

export default function EventPage({ id }: { id: string }) {
  const { data: event, error, refetch } = useApiQuery<EventView>(`/api/events/${id}`);
  if (error) return <LoadProblem error={error} />;
  if (!event) return <div className="skeleton" style={{ height: 420 }} />;
  const { booking } = event;
  const active = booking && ['confirmed', 'held', 'waiting'].includes(booking.status);
  return (
    <>
      <div className={appStyles.head}>
        <div>
          <h1>{event.title}</h1>
          <p>{whenIs(event)}</p>
        </div>
        {event.cancelled && <Chip tone="rose" size="lg">Cancelled</Chip>}
      </div>
      {event.cancelled && <Banner variant="danger">This event is not going ahead.{booking?.amount ? ' Your money is being sent back to however you paid.' : ''}</Banner>}
      <div className={styles.detail}>
        <div className={appStyles.stack}>
          <section className={appStyles.card} aria-label="Details">
            <dl className={appStyles.facts}>
              {event.venue && <><dt>Where</dt><dd>{[event.venue, event.city].filter(Boolean).join(', ')}</dd></>}
              {event.online && <><dt>Online</dt><dd>{event.link ? <a href={event.link} target="_blank" rel="noreferrer">Join here</a> : 'The link appears here once you have a ticket.'}</dd></>}
              {event.chapter && <><dt>Chapter</dt><dd>{event.chapter}</dd></>}
              <dt>For</dt><dd>{event.audience}</dd>
              {!event.over && <><dt>Book by</dt><dd>{formatDateTime(event.closesAt)}</dd></>}
            </dl>
            {event.about && <p className={styles.about}>{event.about}</p>}
          </section>
          {event.started && !event.cancelled && <Photos eventId={id} />}
        </div>
        <div className={appStyles.stack}>
          {booking && (active || booking.invoices.length > 0) && <Booking event={event} booking={booking} onChanged={refetch} />}
          {!active && event.canBook && !event.cancelled && <Book event={event} onBooked={refetch} />}
          {!active && !event.canBook && !event.cancelled && <p className={appStyles.hint}>{event.over ? 'This event is over.' : 'Booking has closed.'}</p>}
        </div>
      </div>
    </>
  );
}
