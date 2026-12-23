'use client';

import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import type { EventView } from '@campus/core/events/read';
import { rupees } from '@campus/core/payments/paise';
import { formatDateTime } from '@campus/core/utils';
import Button from '@campus/ui/Button';
import { Banner } from '@campus/ui/Display';
import { Input, Select } from '@campus/ui/Field';
import { useToast } from '@campus/ui/Toast';
import { api, ApiClientError } from '@campus/ui/client/api';
import { useAction } from '@campus/ui/client/hooks';
import { goPay } from '@/lib/client/pay';
import appStyles from '@/app/(app)/app.module.css';
import styles from './events.module.css';

type Ticket = EventView['tickets'][number];
const option = (ticket: Ticket) => ({ value: ticket.id, label: `${ticket.name}, ${rupees(ticket.price)}${ticket.gone ? ' (all gone)' : ''}`, disabled: ticket.gone });

export default function Book({ event, onBooked }: { event: EventView; onBooked: () => void }) {
  const toast = useToast();
  const own = event.tickets.filter((ticket) => ticket.who === 'alum');
  const forGuests = event.tickets.filter((ticket) => ticket.who === 'guest');
  const firstOf = (tickets: Ticket[]) => (tickets.find((ticket) => !ticket.gone) ?? tickets[0])?.id ?? '';
  const [ticket, setTicket] = useState(firstOf(own));
  const [guests, setGuests] = useState<Array<{ key: number; name: string; ticket: string }>>([]);
  const [full, setFull] = useState(event.full);
  const priceOf = (id: string) => event.tickets.find((each) => each.id === id)?.price ?? 0;
  const total = priceOf(ticket) + guests.reduce((sum, guest) => sum + priceOf(guest.ticket), 0);
  const saving = own.find((each) => each.id === ticket && !event.member && each.memberPrice !== null && each.memberPrice < each.fullPrice);

  const book = useAction(async (wait: boolean) => {
    try {
      const { status, payment } = await api.post<{ status: string; payment?: string }>(`/api/events/${event.id}`, { ticket, guests: guests.map(({ name, ticket: type }) => ({ name, ticket: type })), wait });
      if (payment) return goPay(payment);
      toast.success(status === 'waiting' ? 'You are on the waiting list' : 'You are going');
      onBooked();
    } catch (error) {
      if (error instanceof ApiClientError && error.code === 'full') setFull(true);
      throw error;
    }
  });
  const setGuest = (key: number, change: Partial<{ name: string; ticket: string }>) => setGuests(guests.map((guest) => (guest.key === key ? { ...guest, ...change } : guest)));

  return (
    <form className={appStyles.card} onSubmit={(submitted) => { submitted.preventDefault(); void book.run(full); }}>
      <h2 className={appStyles.section}>{full ? 'Join the waiting list' : 'Book your place'}</h2>
      {book.error && <Banner variant={full ? 'warning' : 'danger'}>{Object.keys(book.fieldErrors).length ? 'Check your guests’ names.' : book.error}</Banner>}
      {full && <p className={appStyles.hint}>It is full. If places come free they go to whoever has waited longest, and we tell you at once.</p>}
      {event.left !== null && event.left > 0 && !full && <p className={appStyles.hint}>{event.left === 1 ? 'One place left.' : `${event.left} places left.`}</p>}
      {own.length > 1 ? (
        <Select label="Your ticket" value={ticket} onChange={(change) => setTicket(change.target.value)} options={own.map(option)} />
      ) : (
        <p className={styles.line}><span>{own[0]?.name}</span><span>{rupees(priceOf(ticket))}</span></p>
      )}
      {event.member && own.some((each) => each.price < each.fullPrice) && <p className={appStyles.hint}>That is the price for members.</p>}
      {saving && <p className={appStyles.hint}>Members pay {rupees(saving.memberPrice!)}. <a className={appStyles.postLink} href="/membership">See membership</a></p>}
      {guests.map((guest, index) => (
        <div key={guest.key} className={styles.guest}>
          <Input label={`Guest ${index + 1}`} placeholder="Their name" autoComplete="off" maxLength={80} value={guest.name} onChange={(change) => setGuest(guest.key, { name: change.target.value })} error={book.fieldErrors[`guests.${index}.name`]} />
          <Select label="Ticket" value={guest.ticket} onChange={(change) => setGuest(guest.key, { ticket: change.target.value })} options={forGuests.map(option)} />
          <Button variant="ghost" icon={<X size={16} />} aria-label={`Remove guest ${index + 1}`} onClick={() => setGuests(guests.filter((each) => each.key !== guest.key))} />
        </div>
      ))}
      {guests.length < event.maxGuests && forGuests.length > 0 && (
        <div><Button size="sm" variant="secondary" icon={<Plus size={15} />} onClick={() => setGuests([...guests, { key: Date.now(), name: '', ticket: firstOf(forGuests) }])}>Bring a guest</Button></div>
      )}
      {total > 0 && <p className={`${styles.line} ${styles.total}`}><span>To pay</span><span>{rupees(total)}</span></p>}
      {total > 0 && <p className={appStyles.hint}>{event.refundUntil ? `You can cancel and get all of it back until ${formatDateTime(event.refundUntil)}.` : 'Tickets for this cannot be refunded unless it is cancelled.'}</p>}
      <Button type="submit" loading={book.pending} disabled={guests.some((guest) => guest.name.trim().length < 2)}>{full ? 'Join the waiting list' : total > 0 ? 'Go to payment' : 'Book'}</Button>
    </form>
  );
}
