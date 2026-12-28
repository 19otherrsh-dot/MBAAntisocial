'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Gift } from 'lucide-react';
import type { MyGiving as Mine } from '@campus/core/giving/read';
import { LAW } from '@campus/core/giving/law';
import { RHYTHM_META } from '@campus/core/giving/rhythm';
import { inRupees } from '@campus/core/payments/paise';
import { formatDate } from '@campus/core/utils';
import LoadProblem from '@campus/ui/LoadProblem';
import Button from '@campus/ui/Button';
import Dialog from '@campus/ui/Dialog';
import { Banner, Chip, EmptyState } from '@campus/ui/Display';
import { useToast } from '@campus/ui/Toast';
import { api } from '@campus/ui/client/api';
import { useAction, useApiQuery, useNow } from '@campus/ui/client/hooks';
import { useConfirm } from '@campus/ui/useConfirm';
import { invoiceTitle } from '@campus/ui/payments/labels';
import styles from '@/app/(app)/app.module.css';
import { goPay } from '@/lib/client/pay';
import Head from '../office/Head';
import DonorFields, { startDonor } from './DonorFields';

const JUST_NOW = 10 * 60_000;
type OneGift = Mine['gifts'][number];
type Promised = Mine['pledges'][number];

export default function MyGiving() {
  const { data, error, refetch } = useApiQuery<Mine>('/api/gifts');
  const now = useNow();
  const [adding, setAdding] = useState<OneGift | null>(null);
  const [last] = data?.gifts ?? [];
  const fresh = last && !last.returned && now - new Date(last.at).getTime() < JUST_NOW;
  return (
    <>
      <Head title="Your giving" body="What you have given, what you have promised, and your receipts." />
      <LoadProblem error={error} />
      {!data && !error && <div className="skeleton" style={{ height: 200 }} />}
      {data && data.gifts.length + data.pledges.length === 0 && <EmptyState art={<Gift size={28} />} title="Nothing yet" body="Gifts you make to your college show up here, with their receipts." />}
      <div className={styles.narrow}>
        {fresh && <Banner variant="success" title={`Thank you for giving ${inRupees(last.amount)}`}>It has reached {last.appeal}. Your receipt is below.</Banner>}
        {data?.pledges.map((pledge) => <Pledge key={pledge.id} pledge={pledge} onChanged={refetch} />)}
        {data?.gifts.map((gift) => <GiftCard key={gift.id} gift={gift} onAddTax={() => setAdding(gift)} onChanged={refetch} />)}
      </div>
      {adding && <TaxDetails gift={adding} onClose={() => setAdding(null)} onDone={() => { setAdding(null); refetch(); }} />}
    </>
  );
}

const STATE: Record<Promised['status'], { label: string; tone: 'teal' | 'slate' }> = { waiting: { label: 'Not started', tone: 'slate' }, active: { label: 'Going on', tone: 'teal' }, done: { label: 'Kept', tone: 'teal' }, stopped: { label: 'Stopped', tone: 'slate' } };

function Pledge({ pledge, onChanged }: { pledge: Promised; onChanged: () => void }) {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const next = useAction(async () => goPay((await api.post<{ payment: string }>(`/api/pledges/${pledge.id}`)).payment));
  const stop = useAction(async () => {
    if (!(await confirm({ title: 'Stop this?', body: pledge.auto ? 'Your bank is told at once, and takes nothing more. What you have given stays given.' : 'We will not remind you again. What you have given stays given.', confirmLabel: 'Stop it', destructive: true }))) return;
    await api.delete(`/api/pledges/${pledge.id}`);
    toast.success('Stopped');
    onChanged();
  });
  const { label, tone } = STATE[pledge.status];
  const title = pledge.times === 1 ? inRupees(pledge.amount) : `${inRupees(pledge.amount)} ${RHYTHM_META[pledge.every].each}`;
  return (
    <section className={styles.card} aria-label={`Promise to ${pledge.appeal}`}>
      <div className={styles.cardHead}>
        <div><h2 className={styles.section}>{title}</h2><p className={styles.hint}>To {pledge.appeal}{pledge.times ? `. ${pledge.given} of ${pledge.times} given` : `. Given ${pledge.given === 1 ? 'once' : `${pledge.given} times`}`}.</p></div>
        <Chip tone={tone}>{label}</Chip>
      </div>
      {pledge.status === 'active' && pledge.nextOn && <p>{pledge.auto ? 'Your bank sends the next one around' : 'Next one due on'} {formatDate(pledge.nextOn)}.</p>}
      {(next.error || stop.error) && <Banner variant="danger">{next.error ?? stop.error}</Banner>}
      {pledge.status === 'active' && <div className="row gap-2 wrap">{!pledge.auto && <Button loading={next.pending} onClick={() => next.run()}>Give {inRupees(pledge.amount)} now</Button>}<Button variant="ghost" loading={stop.pending} onClick={() => stop.run()}>Stop</Button></div>}
      {dialog}
    </section>
  );
}

function GiftCard({ gift, onAddTax, onChanged }: { gift: OneGift; onAddTax: () => void; onChanged: () => void }) {
  const show = useAction(async () => {
    await api.patch('/api/gifts', { action: 'show', id: gift.id, shown: gift.shown === 'named' ? 'hidden' : 'named' });
    onChanged();
  });
  return (
    <section className={styles.card} aria-label={`Gift to ${gift.appeal}`}>
      <div className={styles.cardHead}>
        <div><h2 className={styles.section}>{gift.appeal}</h2><p className={styles.hint}>{formatDate(gift.at)}</p></div>
        <strong>{inRupees(gift.amount)}</strong>
      </div>
      {gift.returned && <p className={styles.hint}>Sent back to you.</p>}
      {show.error && <Banner variant="danger">{show.error}</Banner>}
      <div className="row gap-3 wrap">
        {gift.papers.map((paper) => <Link key={paper.id} href={`/invoices/${paper.id}`} className={styles.postLink}>{invoiceTitle(paper.kind, true)} {paper.number}</Link>)}
      </div>
      {!gift.returned && (
        <div className="row gap-2 wrap">
          {gift.canAddTax && <Button size="sm" variant="secondary" onClick={onAddTax}>Add tax details</Button>}
          <Button size="sm" variant="ghost" loading={show.pending} onClick={() => show.run()}>{gift.shown === 'named' ? 'Take my name off the list' : 'Show my name on the list'}</Button>
        </div>
      )}
    </section>
  );
}

function TaxDetails({ gift, onClose, onDone }: { gift: OneGift; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [donor, setDonor] = useState(() => ({ ...startDonor(gift.donor.name, gift.donor), claim: true, keepId: false }));
  const save = useAction(async () => {
    await api.patch('/api/gifts', { action: 'tax', id: gift.id, donor });
    toast.success('Added', 'Your college puts it on its yearly statement.');
    onDone();
  });
  return (
    <Dialog open onClose={onClose} title="Add tax details" description={`So that your college can give you a certificate in ${LAW.certificate}. This covers your other gifts this year too.`} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={save.pending} onClick={() => save.run()}>Save</Button></>}>
      {save.error && !Object.keys(save.fieldErrors).length && <Banner variant="danger">{save.error}</Banner>}
      <DonorFields value={donor} onChange={(next) => setDonor({ ...next, claim: true, keepId: false })} errors={save.fieldErrors} last={null} deduct settled />
    </Dialog>
  );
}
