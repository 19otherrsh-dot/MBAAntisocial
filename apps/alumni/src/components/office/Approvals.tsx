'use client';

import { useState } from 'react';
import { UserCheck } from 'lucide-react';
import { timeAgo } from '@campus/core/utils';
import LoadProblem from '@campus/ui/LoadProblem';
import Button from '@campus/ui/Button';
import Dialog from '@campus/ui/Dialog';
import { Chip, EmptyState } from '@campus/ui/Display';
import { useToast } from '@campus/ui/Toast';
import { useConfirm } from '@campus/ui/useConfirm';
import { api, errorMessage } from '@campus/ui/client/api';
import { useApiQuery } from '@campus/ui/client/hooks';
import type { QueueEntry } from '@/lib/joining/requests';
import styles from '@/app/(app)/app.module.css';
import CopyLink from './CopyLink';
import Head from './Head';

export default function Approvals() {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const { data, error, mutate } = useApiQuery<{ requests: QueueEntry[] }>('/api/office/requests');
  const [busy, setBusy] = useState('');
  const [link, setLink] = useState<{ name: string; url: string } | null>(null);

  const decide = async (entry: QueueEntry, approve: boolean) => {
    if (!approve && !(await confirm({ title: `Decline ${entry.name}?`, body: 'We do not email them about it. They can ask again.', confirmLabel: 'Decline', destructive: true }))) return;
    setBusy(entry.id);
    try {
      const { url } = await api.post<{ url: string | null }>('/api/office/requests', { id: entry.id, approve });
      mutate(({ requests }) => ({ requests: requests.filter((row) => row.id !== entry.id) }));
      if (url) setLink({ name: entry.name, url });
      else toast.success(approve ? `${entry.name} is approved` : 'Declined', approve ? 'We have emailed them.' : undefined);
    } catch (caught) {
      toast.error('That did not go through', errorMessage(caught));
    } finally {
      setBusy('');
    }
  };

  return (
    <>
      <Head title="Approvals" body="People who asked to join and could not be matched for certain. Batchmates can let them in too." />
      <LoadProblem error={error} />
      {!data && !error && <div className="skeleton" style={{ height: 220 }} />}
      {data?.requests.length === 0 && <EmptyState art={<UserCheck size={28} />} title="Nobody is waiting" body="New requests appear here." />}
      <div className={styles.stack}>
        {data?.requests.map((entry) => (
          <article key={entry.id} className={styles.card} aria-label={entry.name}>
            <div className={styles.cardHead}>
              <div>
                <h2 className={styles.section}>{entry.name}</h2>
                <p className={styles.hint}>{[entry.programme, `class of ${entry.gradYear}`, entry.rollNumber && `roll ${entry.rollNumber}`].filter(Boolean).join(', ')} · asked {timeAgo(entry.at)}</p>
              </div>
              {!entry.emailConfirmed && <Chip tone="amber">Email not confirmed</Chip>}
            </div>
            {entry.note && <p>“{entry.note}”</p>}
            <dl className={styles.facts}>
              <dt>Email</dt><dd>{entry.email}</dd>
              <dt>On your list</dt>
              <dd>
                {entry.onList
                  ? `Looks like ${entry.onList.name}, ${entry.onList.gradYear}${entry.onList.email ? `, ${entry.onList.email}` : ''}${entry.onList.rollNumber ? `, roll ${entry.onList.rollNumber}` : ''}${entry.onList.taken ? '. Someone has already joined with that record.' : ''}`
                  : 'No match'}
              </dd>
              <dt>Vouched for by</dt><dd>{entry.vouchedBy.length ? entry.vouchedBy.join(', ') : `Nobody yet. ${entry.vouchesNeeded} needed without you.`}</dd>
              {entry.doubtedBy.length > 0 && <><dt>Not recognised by</dt><dd>{entry.doubtedBy.join(', ')}</dd></>}
            </dl>
            <div className="row gap-2 wrap">
              <Button disabled={busy === entry.id} onClick={() => decide(entry, true)} aria-label={`Approve ${entry.name}`}>Approve</Button>
              <Button variant="ghost" disabled={busy === entry.id} onClick={() => decide(entry, false)} aria-label={`Decline ${entry.name}`}>Decline</Button>
            </div>
          </article>
        ))}
      </div>
      {link && (
        <Dialog open onClose={() => setLink(null)} title={`${link.name} is approved`} description="We could not email them, so pass this link on yourself. Whoever opens it joins as them.">
          <CopyLink url={link.url} />
        </Dialog>
      )}
      {dialog}
    </>
  );
}
