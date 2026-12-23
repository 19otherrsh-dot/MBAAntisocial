import Link from 'next/link';
import type { EventCard as Card } from '@campus/core/events/read';
import { whenIs } from '@campus/core/events/when';
import { rupees } from '@campus/core/payments/paise';
import { APP_TIME_ZONE } from '@campus/core/time';
import { cn } from '@campus/core/utils';
import { Chip } from '@campus/ui/Display';
import styles from './events.module.css';

const MINE = { confirmed: 'You are going', held: 'Waiting for you to pay', waiting: 'On the waiting list', cancelled: '', expired: '' } as const;

/** When the date is, at the place it happens. */
export function DateBlock({ at }: { at: Date | string }) {
  const part = (options: Intl.DateTimeFormatOptions) => new Date(at).toLocaleDateString('en-IN', { timeZone: APP_TIME_ZONE, ...options });
  return <span className={styles.date} aria-hidden><span>{part({ month: 'short' })}</span><b>{part({ day: 'numeric' })}</b><span>{part({ weekday: 'short' })}</span></span>;
}

const priceOf = ({ from, to }: Card) => (from === to ? rupees(from) : `From ${rupees(from)}`);

export default function EventCard({ event, past = false }: { event: Card; past?: boolean }) {
  return (
    <Link href={`/events/${event.id}`} className={cn(styles.event, past && styles.past)}>
      <DateBlock at={event.startsAt} />
      <span className={styles.eventText}>
        <strong>{event.title}</strong>
        <span>{whenIs(event)}</span>
        <span>{[event.venue || (event.online ? 'Online' : ''), event.city, event.chapter && `${event.chapter} chapter`].filter(Boolean).join(', ')}</span>
        {!past && (
          <span className="row gap-2 wrap" style={{ marginTop: 'var(--s-1)' }}>
            {event.cancelled ? <Chip tone="rose">Cancelled</Chip> : <Chip outline>{priceOf(event)}</Chip>}
            {event.mine && MINE[event.mine] && !event.cancelled && <Chip tone={event.mine === 'confirmed' ? 'teal' : 'amber'}>{MINE[event.mine]}</Chip>}
            {event.full && !event.mine && !event.cancelled && <Chip tone="amber">Full</Chip>}
          </span>
        )}
      </span>
    </Link>
  );
}
