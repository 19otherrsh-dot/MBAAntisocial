'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Gift, Plus, Search } from 'lucide-react';
import type { GiftList, GivingDesk } from '@campus/core/giving/office';
import { DONOR_ID_META, FIRST_DAY, maskId } from '@campus/core/giving/law';
import type { ShownAs } from '@campus/core/models/Giving';
import { inRupees, toPaise } from '@campus/core/payments/paise';
import { formatDate } from '@campus/core/utils';
import LoadProblem from '@campus/ui/LoadProblem';
import Button from '@campus/ui/Button';
import Dialog from '@campus/ui/Dialog';
import { Banner, Chip, EmptyState } from '@campus/ui/Display';
import { Input, Select } from '@campus/ui/Field';
import { useToast } from '@campus/ui/Toast';
import { api } from '@campus/ui/client/api';
import { useAction, useApiQuery, useDebounced } from '@campus/ui/client/hooks';
import { useButtonAction } from '@campus/ui/client/useButtonAction';
import { WAY } from '@campus/ui/payments/labels';
import Choice from '@/components/giving/Choice';
import DonorFields, { startDonor } from '@/components/giving/DonorFields';
import styles from '@/app/(app)/app.module.css';

const PATH = '/api/office/giving/gifts';
type Row = GiftList['gifts'][number];

export default function Gifts({ desk, onChanged }: { desk: GivingDesk; onChanged: () => void }) {
  const [q, setQ] = useState('');
  const [appeal, setAppeal] = useState('');
  const [show, setShow] = useState('given');
  const [recording, setRecording] = useState(false);
  const [editing, setEditing] = useState<Row | null>(null);
  const query = { q: useDebounced(q.trim()), appeal, show, limit: 25 };
  const { data, error, mutate, refetch } = useApiQuery<GiftList>(PATH, query);
  const more = useButtonAction(async () => {
    const next = await api.get<GiftList>(PATH, { ...query, page: data!.pagination.page + 1 });
    mutate((current) => ({ ...next, gifts: [...current.gifts, ...next.gifts] }));
  });
  const done = () => { setRecording(false); setEditing(null); refetch(); onChanged(); };
  const begun = desk.appeals.filter(({ state }) => state !== 'draft');
  return (
    <>
      <div className={styles.cardHead}>
        <p className={styles.hint}>{data ? `${data.pagination.total.toLocaleString('en-IN')} here, ${inRupees(data.raised)} in all.` : ' '} To send one back, refund its payment under Payments.</p>
        <Button size="sm" variant="secondary" icon={<Plus size={15} />} disabled={begun.length === 0} onClick={() => setRecording(true)}>Record a gift</Button>
      </div>
      <div className={styles.filters}>
        <Input label="Search" type="search" icon={<Search size={15} />} placeholder="Name or email" value={q} onChange={(event) => setQ(event.target.value)} />
        <Select label="Appeal" value={appeal} onChange={(event) => setAppeal(event.target.value)} options={[{ value: '', label: 'All' }, ...begun.map(({ id, title }) => ({ value: id, label: title }))]} />
        <Select label="Show" value={show} onChange={(event) => setShow(event.target.value)} options={[{ value: 'given', label: 'Given' }, { value: 'no_id', label: 'Without a tax number' }, { value: 'returned', label: 'Sent back' }]} />
      </div>
      <LoadProblem error={error} />
      {!data && !error && <div className="skeleton" style={{ height: 200 }} />}
      {data?.gifts.length === 0 && <EmptyState art={<Gift size={28} />} title="None here" body="Gifts made in the app show up by themselves. Record cheques and transfers here." />}
      {data && data.gifts.length > 0 && (
        <div className={styles.tableWrap}>
          <table className={`${styles.table} ${styles.cards}`}>
            <thead><tr><th scope="col">Who</th><th scope="col">For</th><th scope="col">Amount</th><th scope="col">When</th><th scope="col">Tax number</th><th scope="col">Receipt</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {data.gifts.map((gift) => (
                <tr key={gift.id}>
                  <td><strong>{gift.donor.name}</strong>{gift.gradYear && ` ${gift.gradYear}`}<br /><span className={styles.hint}>{gift.email}</span></td>
                  <td>{gift.appeal}</td>
                  <td>{inRupees(gift.amount)} {!gift.live && <Chip tone="amber">Test</Chip>} {gift.fund === 'foreign' && <Chip outline>FCRA</Chip>}</td>
                  <td>{formatDate(gift.at)}<span className={styles.hint} style={{ display: 'block' }}>{WAY[gift.method] ?? gift.method}</span></td>
                  <td data-label="Tax number:">{gift.hasId ? `${DONOR_ID_META[gift.donor.idType].label} ${maskId(gift.donor.idTail)}` : <Chip tone="amber">Missing</Chip>}</td>
                  <td>{gift.papers.map((paper) => <Link key={paper.id} href={`/invoices/${paper.id}`} className={styles.postLink} style={{ display: 'block' }}>{paper.number}</Link>)}</td>
                  <td><div className={styles.rowActions}>{!gift.returned && <Button size="sm" variant="ghost" aria-label={`Tax details of ${gift.donor.name}`} onClick={() => setEditing(gift)}>Tax details</Button>}</div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data?.pagination.hasMore && <Button variant="secondary" loading={more.pending} onClick={() => more.run()}>Show more</Button>}
      {recording && <Record desk={desk} appeals={begun} onClose={() => setRecording(false)} onDone={done} />}
      {editing && <Details gift={editing} deduct={desk.setup.deduct} onClose={() => setEditing(null)} onDone={done} />}
    </>
  );
}

const SHOWN = [{ value: 'named', label: 'Show their name' }, { value: 'hidden', label: 'Keep it private' }] as const;
const today = () => new Date().toLocaleDateString('en-CA');

function Record({ desk, appeals, onClose, onDone }: { desk: GivingDesk; appeals: GivingDesk['appeals']; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [once] = useState(() => crypto.randomUUID());
  const [form, setForm] = useState({ appeal: (appeals.find(({ state }) => state === 'open') ?? appeals[0]).id, amount: '', how: 'cheque', reference: '', at: today(), email: '', gradYear: '' });
  const [shown, setShown] = useState<ShownAs | null>(null);
  const [donor, setDonor] = useState(() => startDonor('', null));
  const save = useAction(async () => {
    await api.post(PATH, {
      ...form, once, shown: shown ?? undefined, amount: toPaise(form.amount) ?? 0, gradYear: Number(form.gradYear) || null, at: new Date(`${form.at}T${form.at === today() ? new Date().toTimeString().slice(0, 8) : '12:00:00'}`).toISOString(),
      fund: donor.citizen === false ? 'foreign' : 'main', donor: { ...donor, citizen: donor.citizen ?? undefined },
    });
    toast.success('Recorded', 'Its receipt is ready to send.');
    onDone();
  });
  const bind = (field: keyof typeof form) => ({ value: form[field], onChange: (event: { target: { value: string } }) => setForm({ ...form, [field]: event.target.value }), error: save.fieldErrors[field] });
  return (
    <Dialog open onClose={onClose} title="Record a gift" description="For money that came some other way. It counts towards the appeal and gets a receipt." footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={save.pending} onClick={() => save.run()}>Record it</Button></>}>
      {save.error && !Object.keys(save.fieldErrors).length && <Banner variant="danger">{save.error}</Banner>}
      {save.fieldErrors.fund && <Banner variant="danger">{save.fieldErrors.fund}</Banner>}
      <Select label="Appeal" options={appeals.map(({ id, title }) => ({ value: id, label: title }))} {...bind('appeal')} />
      <div className={styles.two}>
        <Input label="Amount, ₹" inputMode="decimal" {...bind('amount')} />
        <Select label="How it came" options={Object.entries(WAY).map(([value, label]) => ({ value, label }))} {...bind('how')} />
        {form.how !== 'cash' && <Input label="Cheque or transfer number" maxLength={80} {...bind('reference')} />}
        <Input label="Received on" type="date" min={FIRST_DAY.toLocaleDateString('en-CA')} max={today()} {...bind('at')} />
      </div>
      {form.how === 'cash' && <p className={styles.hint}>Over ₹2,000 in cash, the donor gets no tax deduction.</p>}
      <DonorFields value={donor} onChange={setDonor} errors={save.fieldErrors} last={null} deduct={desk.setup.deduct} own={false} />
      <div className={styles.two}>
        <Input label="Email" optional type="email" {...bind('email')} />
        <Input label="Graduated in" optional inputMode="numeric" maxLength={4} hint="Counts for their batch." {...bind('gradYear')} />
      </div>
      <Choice<ShownAs> label="On the list of people who gave" hint="Ask them. If you have not, keep it private." value={shown} onChange={setShown} options={SHOWN} error={save.fieldErrors.shown} />
    </Dialog>
  );
}

function Details({ gift, deduct, onClose, onDone }: { gift: Row; deduct: boolean; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [donor, setDonor] = useState(() => ({ ...startDonor(gift.donor.name, gift.donor), claim: true }));
  const save = useAction(async () => {
    await api.patch(`${PATH}/${gift.id}`, donor);
    toast.success('Saved', 'The receipt stays as it was issued. The tax statement uses this.');
    onDone();
  });
  return (
    <Dialog open onClose={onClose} title={`${gift.donor.name}’s tax details`} description="For the yearly statement, and the certificate that comes of it." footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={save.pending} onClick={() => save.run()}>Save</Button></>}>
      {save.error && !Object.keys(save.fieldErrors).length && <Banner variant="danger">{save.error}</Banner>}
      <DonorFields value={donor} onChange={(next) => setDonor({ ...next, claim: true })} errors={save.fieldErrors} last={gift.hasId ? gift.donor : null} deduct={deduct} own={false} settled />
    </Dialog>
  );
}
