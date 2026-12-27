'use client';

import { useState } from 'react';
import { IdCard, Plus, Search } from 'lucide-react';
import type { MemberList, PlanView } from '@campus/core/dues/service';
import type { PlanKind } from '@campus/core/models/Dues';
import { GST_RATES } from '@campus/core/payments/gst';
import { rupees, toPaise } from '@campus/core/payments/paise';
import { formatDate } from '@campus/core/utils';
import Button from '@campus/ui/Button';
import Dialog from '@campus/ui/Dialog';
import { Banner, Chip, EmptyState } from '@campus/ui/Display';
import { Input, Select, Textarea } from '@campus/ui/Field';
import { useToast } from '@campus/ui/Toast';
import { api, errorMessage } from '@campus/ui/client/api';
import { useAction, useApiQuery, useDebounced } from '@campus/ui/client/hooks';
import { useButtonAction } from '@campus/ui/client/useButtonAction';
import { useConfirm } from '@campus/ui/useConfirm';
import styles from '@/app/(app)/app.module.css';
import Head from './Head';
import PersonPicker, { type Picked } from './PersonPicker';

const KIND: Record<PlanKind, string> = { yearly: 'One year', lifetime: 'For life' };
const KINDS = Object.entries(KIND).map(([value, label]) => ({ value, label }));

export default function Memberships() {
  return <><Head title="Memberships" body="Plans people can join, and everyone who has." /><div className={styles.stack}><Plans /><Members /></div></>;
}

function Plans() {
  const { data, error, refetch } = useApiQuery<{ plans: PlanView[] }>('/api/office/plans');
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [adding, setAdding] = useState(false);
  const close = async (plan: PlanView) => {
    if (!(await confirm({ title: `Close “${plan.name}”?`, body: 'Nobody new can take it. Whoever has it keeps it. To change a price, close the plan and open another.', confirmLabel: 'Close it', destructive: true }))) return;
    await api.delete('/api/office/plans', { id: plan.id }).then(() => { toast.success('Closed'); refetch(); }, (caught) => toast.error('That did not go through', errorMessage(caught)));
  };
  return (
    <section className={styles.stack} aria-labelledby="plans">
      <div className={styles.cardHead}><h2 id="plans" className={styles.section}>Plans</h2><Button size="sm" variant="secondary" icon={<Plus size={15} />} onClick={() => setAdding(true)}>New plan</Button></div>
      {error && <Banner variant="danger">{error}</Banner>}
      {data?.plans.length === 0 && <p className={styles.hint}>None yet, so nobody can join by themselves.</p>}
      <div className={styles.people}>
        {data?.plans.map((plan) => (
          <div key={plan.id} className={styles.card}>
            <div><h3 className={styles.section}>{plan.name}</h3><p>{rupees(plan.price)} <span className={styles.hint}>{plan.kind === 'lifetime' ? 'once, for life' : 'for a year'}</span></p></div>
            {plan.about && <p className={styles.hint}>{plan.about}</p>}
            <div style={{ marginTop: 'auto' }}><Button size="sm" variant="ghost" aria-label={`Close ${plan.name}`} onClick={() => close(plan)}>Close</Button></div>
          </div>
        ))}
      </div>
      {adding && <NewPlan onClose={() => setAdding(false)} onSaved={() => { setAdding(false); refetch(); }} />}
      {dialog}
    </section>
  );
}

function NewPlan({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState<{ name: string; kind: string; price: string; about: string; gstRate: string }>({ name: '', kind: 'yearly' satisfies PlanKind, price: '', about: '', gstRate: '0' });
  const save = useAction(async () => {
    await api.post('/api/office/plans', { ...form, price: toPaise(form.price) ?? -1, gstRate: Number(form.gstRate) });
    onSaved();
  });
  const bind = (field: keyof typeof form) => ({ value: form[field], onChange: (event: { target: { value: string } }) => setForm({ ...form, [field]: event.target.value }), error: save.fieldErrors[field] });
  return (
    <Dialog open onClose={onClose} title="New plan" footer={<><Button variant="ghost" onClick={onClose}>Never mind</Button><Button loading={save.pending} disabled={!form.price.trim()} onClick={() => save.run()}>Open it</Button></>}>
      {save.error && !Object.keys(save.fieldErrors).length && <Banner variant="danger">{save.error}</Banner>}
      <Input label="Name" maxLength={60} placeholder="Annual member" {...bind('name')} />
      <div className={styles.two}>
        <Select label="Lasts" options={KINDS} {...bind('kind')} />
        <Input label="Price, ₹" inputMode="decimal" hint="Counting GST. 0 for free." {...bind('price')} />
        <Select label="GST" options={GST_RATES.map((rate) => ({ value: String(rate), label: `${rate}%` }))} hint="Ask your accountant." {...bind('gstRate')} />
      </div>
      <Textarea label="What members get" optional rows={3} maxLength={400} showCount {...bind('about')} />
    </Dialog>
  );
}

function Members() {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [q, setQ] = useState('');
  const [state, setState] = useState('');
  const [giving, setGiving] = useState(false);
  const query = { q: useDebounced(q.trim()), state, limit: 25 };
  const { data, error, mutate, refetch } = useApiQuery<MemberList>('/api/office/members', query);
  const more = useButtonAction(async () => {
    const next = await api.get<MemberList>('/api/office/members', { ...query, page: data!.pagination.page + 1 });
    mutate((current) => ({ ...next, members: [...current.members, ...next.members] }));
  });
  const takeBack = async (member: MemberList['members'][number], term: MemberList['members'][number]['terms'][number]) => {
    if (!(await confirm({ title: `Take back ${member.name}’s “${term.plan}”?`, body: 'Their card stops working unless something else still covers them.', confirmLabel: 'Take it back', destructive: true }))) return;
    await api.delete('/api/office/members', { id: member.id, term: term.id }).then(() => { toast.success('Taken back'); refetch(); }, (caught) => toast.error('That did not go through', errorMessage(caught)));
  };
  const count = (key: keyof MemberList['counts']) => (data ? ` (${data.counts[key]})` : '');
  return (
    <section className={styles.stack} aria-labelledby="members">
      <div className={styles.cardHead}><h2 id="members" className={styles.section}>Members</h2><Button size="sm" variant="secondary" onClick={() => setGiving(true)}>Give a membership</Button></div>
      <div className={styles.filters}>
        <Input label="Search" type="search" icon={<Search size={15} />} placeholder="Name" value={q} onChange={(event) => setQ(event.target.value)} />
        <Select label="Show" value={state} onChange={(event) => setState(event.target.value)} options={[{ value: '', label: 'Everyone' }, { value: 'current', label: `Current${count('current')}` }, { value: 'ending', label: `Ending within 30 days${count('ending')}` }, { value: 'ended', label: `Ended${count('ended')}` }]} />
      </div>
      {error && <Banner variant="danger">{error}</Banner>}
      {!data && !error && <div className="skeleton" style={{ height: 160 }} />}
      {data?.members.length === 0 && <EmptyState art={<IdCard size={28} />} title="Nobody here" body="People who join, or are given a membership, are listed here." />}
      {data && data.members.length > 0 && (
        <div className={styles.tableWrap}>
          <table className={`${styles.table} ${styles.cards}`}>
            <thead><tr><th scope="col">Name</th><th scope="col">Number</th><th scope="col">Until</th><th scope="col">What they have had</th></tr></thead>
            <tbody>
              {data.members.map((member) => (
                <tr key={member.id}>
                  <td><strong>{member.name || 'Someone who has left'}</strong>{member.gradYear && <span className={styles.hint}> {member.gradYear}</span>}</td>
                  <td data-label="Number">{member.number}</td>
                  <td data-label={member.lifetime ? undefined : 'Until'}>{member.lifetime ? 'For life' : formatDate(member.endsAt!)} {!member.current && <Chip tone="amber">Ended</Chip>}</td>
                  <td>{member.terms.map((term) => (
                    <span key={term.id} style={{ display: 'block' }}>
                      {term.plan}, from {formatDate(term.from)}{term.note && `. ${term.note}`} {!term.paid && <Button size="sm" variant="ghost" aria-label={`Take back ${member.name}’s ${term.plan}`} onClick={() => takeBack(member, term)}>Take back</Button>}
                    </span>
                  ))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data?.pagination.hasMore && <Button variant="secondary" loading={more.pending} onClick={() => more.run()}>Show more</Button>}
      {giving && <Give onClose={() => setGiving(false)} onGiven={() => { setGiving(false); refetch(); }} />}
      {dialog}
    </section>
  );
}

function Give({ onClose, onGiven }: { onClose: () => void; onGiven: () => void }) {
  const toast = useToast();
  const [person, setPerson] = useState<Picked | null>(null);
  const [kind, setKind] = useState<string>('yearly' satisfies PlanKind);
  const [note, setNote] = useState('');
  const give = useAction(async () => {
    await api.post('/api/office/members', { user: person!.id, kind, note });
    toast.success(`${person!.name} is a member`, 'They have been told.');
    onGiven();
  });
  return (
    <Dialog open onClose={onClose} title="Give a membership" description="For someone who paid another way, or is an honorary member. No receipt is made." footer={<><Button variant="ghost" onClick={onClose}>Never mind</Button><Button loading={give.pending} disabled={!person || note.trim().length < 3} onClick={() => give.run()}>Give it</Button></>}>
      {give.error && <Banner variant="danger">{give.error}</Banner>}
      <PersonPicker label="Who" value={person} onChange={setPerson} />
      <Select label="Lasts" value={kind} onChange={(event) => setKind(event.target.value)} options={KINDS} />
      <Input label="Why" maxLength={200} placeholder="Paid by cheque at the 2025 reunion" value={note} onChange={(event) => setNote(event.target.value)} hint="Only your office sees this." error={give.fieldErrors.note} />
    </Dialog>
  );
}
