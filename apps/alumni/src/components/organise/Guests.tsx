'use client';

import { useState } from 'react';
import { Download, Search } from 'lucide-react';
import type { GuestList } from '@campus/core/events/manage';
import { inRupees } from '@campus/core/payments/paise';
import { formatDateTime, timeAgo } from '@campus/core/utils';
import LoadProblem from '@campus/ui/LoadProblem';
import Button from '@campus/ui/Button';
import ButtonLink from '@campus/ui/ButtonLink';
import { Chip } from '@campus/ui/Display';
import { Input, Select } from '@campus/ui/Field';
import { useToast } from '@campus/ui/Toast';
import { api, errorMessage } from '@campus/ui/client/api';
import { useApiQuery, useDebounced } from '@campus/ui/client/hooks';
import { useButtonAction } from '@campus/ui/client/useButtonAction';
import { useConfirm } from '@campus/ui/useConfirm';
import styles from '@/app/(app)/app.module.css';

const STATES = [['confirmed', 'Coming'], ['waiting', 'Waiting'], ['held', 'Paying now'], ['cancelled', 'Cancelled']] as const;

export default function Guests({ id, paid, canRemove, onChanged }: { id: string; paid: boolean; canRemove: boolean; onChanged: () => void }) {
  const path = `/api/organise/events/${id}/people`;
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<string>('confirmed');
  const query = { q: useDebounced(q.trim()), status, limit: 50 };
  const { data, error, mutate } = useApiQuery<GuestList>(path, query);
  const more = useButtonAction(async () => {
    const next = await api.get<GuestList>(path, { ...query, page: data!.pagination.page + 1 });
    mutate((current) => ({ bookings: [...current.bookings, ...next.bookings], pagination: next.pagination }));
  });
  const remove = async (booking: GuestList['bookings'][number]) => {
    if (!(await confirm({ title: `Cancel ${booking.name}’s booking?`, body: `They are told${booking.amount ? ', and get all of their money back' : ''}. Their places go to whoever is waiting.`, confirmLabel: 'Cancel it', destructive: true }))) return;
    await api.delete(path, { id: booking.id }).then(() => { toast.success('Cancelled'); onChanged(); }, (caught) => toast.error('That did not go through', errorMessage(caught)));
  };
  return (
    <section className={styles.stack} aria-label="People">
      <div className={styles.filters}>
        <Input label="Search" type="search" icon={<Search size={15} />} placeholder="Name" value={q} onChange={(event) => setQ(event.target.value)} />
        <Select label="Show" value={status} onChange={(event) => setStatus(event.target.value)} options={STATES.filter(([value]) => paid || value !== 'held').map(([value, label]) => ({ value, label }))} />
        <ButtonLink plain href={`${path}/file`} download variant="secondary" icon={<Download size={15} />}>Download list</ButtonLink>
      </div>
      <LoadProblem error={error} />
      {!data && !error && <div className="skeleton" style={{ height: 160 }} />}
      {data?.bookings.length === 0 && <p className={styles.hint}>Nobody here.</p>}
      {data && data.bookings.length > 0 && (
        <div className={styles.tableWrap}>
          <table className={`${styles.table} ${styles.cards}`}>
            <thead><tr><th scope="col">Name</th><th scope="col">Tickets</th>{paid && <th scope="col">To pay</th>}<th scope="col">Booked</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {data.bookings.map((booking) => (
                <tr key={booking.id}>
                  <td><strong>{booking.name}</strong> {booking.people.some((person) => person.inAt) && <Chip tone="teal">Came in</Chip>}</td>
                  <td>{booking.people.map((person) => (person.guest ? `${person.name} (${person.type})` : person.type)).join(', ')}</td>
                  {paid && <td data-label="To pay">{inRupees(booking.amount)}</td>}
                  <td data-label="Booked">{timeAgo(booking.bookedAt)}{booking.heldUntil && status === 'held' ? `, until ${formatDateTime(booking.heldUntil)}` : ''}</td>
                  <td><div className={styles.rowActions}>{canRemove && status !== 'cancelled' && <Button size="sm" variant="ghost" aria-label={`Cancel ${booking.name}’s booking`} onClick={() => remove(booking)}>Cancel</Button>}</div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data?.pagination.hasMore && <Button variant="secondary" loading={more.pending} onClick={() => more.run()}>Show more</Button>}
      {dialog}
    </section>
  );
}
