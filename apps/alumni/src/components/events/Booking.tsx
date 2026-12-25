'use client';

import Link from 'next/link';
import type { EventView } from '@campus/core/events/read';
import { formatDateTime, formatTime } from '@campus/core/utils';
import Button from '@campus/ui/Button';
import ButtonLink from '@campus/ui/ButtonLink';
import { Banner, Chip } from '@campus/ui/Display';
import { useToast } from '@campus/ui/Toast';
import { api } from '@campus/ui/client/api';
import { useAction } from '@campus/ui/client/hooks';
import { useConfirm } from '@campus/ui/useConfirm';
import { goPay } from '@/lib/client/pay';
import appStyles from '@/app/(app)/app.module.css';
import styles from './events.module.css';

type Booked = NonNullable<EventView['booking']>;

/** Their booking, and whatever they can still do about it. */
export default function Booking({ event, booking, onChanged }: { event: EventView; booking: Booked; onChanged: () => void }) {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const pay = useAction(async () => goPay((await api.post<{ payment: string }>(`/api/bookings/${booking.id}`)).payment));
  const cancel = useAction(async () => {
    const waiting = booking.status === 'waiting';
    const body = waiting
      ? 'You lose your place in the queue.'
      : `${booking.people.length > 1 ? 'All your tickets go' : 'Your ticket goes'} to the next person waiting. ${booking.status !== 'confirmed' || booking.amount === 0 ? '' : booking.refundable ? 'All your money comes back, usually within a week.' : 'It is too late for a refund.'}`;
    if (!(await confirm({ title: waiting ? 'Leave the waiting list?' : 'Cancel your booking?', body, confirmLabel: waiting ? 'Leave it' : 'Cancel booking', destructive: true }))) return;
    const { refunded } = await api.delete<{ refunded: boolean }>(`/api/bookings/${booking.id}`);
    toast.success('Cancelled', refunded ? 'Your refund is on its way.' : undefined);
    onChanged();
  });
  const over = event.started || event.cancelled;

  return (
    <section className={appStyles.card} aria-labelledby="booking">
      <div className={appStyles.cardHead}>
        <h2 id="booking" className={appStyles.section}>{HEADING[booking.status]}</h2>
        {booking.status === 'confirmed' && !event.cancelled && <Chip tone="teal">Booked</Chip>}
      </div>
      {(pay.error || cancel.error) && <Banner variant="danger">{pay.error || cancel.error}</Banner>}
      {booking.status === 'held' && booking.heldUntil && <Banner variant="warning">{booking.offered ? 'A place has come up for you. ' : ''}Pay by {booking.offered ? formatDateTime(booking.heldUntil) : formatTime(booking.heldUntil)} to keep {booking.people.length > 1 ? 'these places' : 'this place'}.</Banner>}
      {booking.status === 'waiting' && <p className={appStyles.hint}>Places go to whoever has waited longest and fits. We tell you here and by email.</p>}
      <ul className={styles.list}>
        {booking.people.map((person) => <li key={person.id} className={styles.line}><span>{person.name}</span><span>{person.type}</span></li>)}
      </ul>
      {booking.status === 'confirmed' && !event.over && !event.cancelled && <ButtonLink href={`/events/${event.id}/ticket`} fullWidth>Show {booking.people.length > 1 ? 'tickets' : 'ticket'}</ButtonLink>}
      {booking.status === 'held' && <Button loading={pay.pending} onClick={() => pay.run()}>Go to payment</Button>}
      {booking.invoices.map((invoice) => <Link key={invoice.id} href={`/invoices/${invoice.id}`} className={appStyles.postLink}>{invoice.kind === 'credit_note' ? 'Refund note' : 'Receipt'} {invoice.number}</Link>)}
      {!over && <Button variant="ghost" loading={cancel.pending} onClick={() => cancel.run()}>{booking.status === 'waiting' ? 'Leave the waiting list' : 'Cancel booking'}</Button>}
      {dialog}
    </section>
  );
}

const HEADING: Record<Booked['status'], string> = { confirmed: 'You are going', held: 'Your places are being held', waiting: 'You are on the waiting list', cancelled: 'Cancelled', expired: 'Not paid for in time' };
