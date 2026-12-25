'use client';

import { useState } from 'react';
import { Gift, Plus } from 'lucide-react';
import { GIFT_TYPE_META, GIFT_TYPES, type GiftType } from '@campus/core/giving/law';
import type { GivingDesk } from '@campus/core/giving/office';
import { toPaise } from '@campus/core/payments/paise';
import { formatDate, pluralise } from '@campus/core/utils';
import Button from '@campus/ui/Button';
import ButtonLink from '@campus/ui/ButtonLink';
import Dialog from '@campus/ui/Dialog';
import { Banner, Chip, EmptyState } from '@campus/ui/Display';
import { Input, Select, Switch, Textarea } from '@campus/ui/Field';
import { useToast } from '@campus/ui/Toast';
import { api } from '@campus/ui/client/api';
import { useAction } from '@campus/ui/client/hooks';
import { useConfirm } from '@campus/ui/useConfirm';
import { Raised } from '@/components/giving/Giving';
import styles from '@/app/(app)/app.module.css';

type Row = GivingDesk['appeals'][number];
const STATE = { draft: { label: 'Draft', tone: 'slate' }, open: { label: 'Open', tone: 'teal' }, closed: { label: 'Closed', tone: 'slate' } } as const;

export default function Appeals({ desk, onChanged, onSetUp }: { desk: GivingDesk; onChanged: () => void; onSetUp: () => void }) {
  const [editing, setEditing] = useState<Row | 'new' | null>(null);
  return (
    <>
      {desk.missing.length > 0 && (
        <Banner variant="warning" title="Before you can open an appeal" action={<Button size="sm" variant="secondary" onClick={onSetUp}>Set-up</Button>}>
          <ul style={{ margin: 0, paddingLeft: 'var(--s-4)', listStyle: 'disc' }}>{desk.missing.map((step) => <li key={step}>{step}</li>)}</ul>
        </Banner>
      )}
      <div><Button icon={<Plus size={16} />} onClick={() => setEditing('new')}>New appeal</Button></div>
      {desk.appeals.length === 0 && <EmptyState art={<Gift size={28} />} title="No appeals yet" body="Write one, look at it, and open it when you are ready." />}
      <div className={styles.people}>{desk.appeals.map((appeal) => <Card key={appeal.id} appeal={appeal} onEdit={() => setEditing(appeal)} onChanged={onChanged} />)}</div>
      {editing && <AppealForm appeal={editing === 'new' ? null : editing} foreign={Boolean(desk.setup.foreign && desk.setup.fcra)} onClose={() => setEditing(null)} onDone={() => { setEditing(null); onChanged(); }} />}
    </>
  );
}

function Card({ appeal, onEdit, onChanged }: { appeal: Row; onEdit: () => void; onChanged: () => void }) {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const move = useAction(async (open: boolean) => {
    if (open && !(await confirm({ title: `Open “${appeal.title}”?`, body: 'Every alum of your college can see it and give to it.', confirmLabel: 'Open it' }))) return;
    const draft = appeal.state === 'draft';
    if (!open && !(await confirm({ title: draft ? `Delete “${appeal.title}”?` : `Close “${appeal.title}”?`, body: draft ? 'Nobody has seen it.' : 'Nobody new can give to it. People who have promised can still keep their promise.', confirmLabel: draft ? 'Delete it' : 'Close it', destructive: true }))) return;
    await api.post(`/api/office/giving/${appeal.id}`, { open });
    toast.success(open ? 'Open' : draft ? 'Deleted' : 'Closed');
    onChanged();
  });
  const { label, tone } = STATE[appeal.state];
  return (
    <article className={styles.card} aria-label={appeal.title}>
      <div className={styles.cardHead}><h2 className={styles.section}>{appeal.title}</h2><Chip tone={tone}>{label}</Chip></div>
      {appeal.state !== 'draft' && <Raised appeal={appeal} />}
      <p className={styles.hint}>{[GIFT_TYPE_META[appeal.giftType].label, appeal.endsAt && `until ${formatDate(appeal.endsAt)}`, appeal.pledges > 0 && pluralise(appeal.pledges, 'promise') + ' open'].filter(Boolean).join(', ')}</p>
      {move.error && <Banner variant="danger">{move.error}</Banner>}
      <div className="row gap-2 wrap" style={{ marginTop: 'auto' }}>
        {appeal.state === 'draft' && <Button size="sm" loading={move.pending} aria-label={`Open ${appeal.title}`} onClick={() => move.run(true)}>Open</Button>}
        <ButtonLink href={`/giving/${appeal.id}`} size="sm" variant="secondary" aria-label={`Look at it: ${appeal.title}`}>Look at it</ButtonLink>
        {appeal.state !== 'closed' && <Button size="sm" variant="ghost" aria-label={`Edit ${appeal.title}`} onClick={onEdit}>Edit</Button>}
        {appeal.state !== 'closed' && <Button size="sm" variant="ghost" aria-label={`${appeal.state === 'draft' ? 'Delete' : 'Close'} ${appeal.title}`} onClick={() => move.run(false)}>{appeal.state === 'draft' ? 'Delete' : 'Close'}</Button>}
      </div>
      {dialog}
    </article>
  );
}

const asText = (paise: number) => (paise ? String(paise / 100) : '');
/** End of the day it says, by the clock on this desk. */
const endOf = (day: string) => (day ? new Date(`${day}T23:59:59`).toISOString() : null);

function AppealForm({ appeal, foreign, onClose, onDone }: { appeal: Row | null; foreign: boolean; onClose: () => void; onDone: () => void }) {
  const [form, setForm] = useState({
    title: appeal?.title ?? '', about: appeal?.about ?? '', goal: asText(appeal?.goal ?? 0), suggested: (appeal?.suggested ?? [100_000, 500_000, 2_500_000]).map(asText).join(', '), giftType: appeal?.giftType ?? ('general' as GiftType),
    endsAt: appeal?.endsAt ? new Date(appeal.endsAt).toLocaleDateString('en-CA') : '', contest: appeal?.contest ?? true, wall: appeal?.wall ?? true, foreign: appeal?.foreign ?? false,
  });
  const save = useAction(async () => {
    const body = { ...form, goal: form.goal.trim() ? (toPaise(form.goal) ?? -1) : 0, suggested: form.suggested.split(/[,;]\s*|\s+/).filter(Boolean).map((each) => toPaise(each) ?? -1), endsAt: endOf(form.endsAt) };
    if (appeal) await api.patch(`/api/office/giving/${appeal.id}`, body);
    else await api.post('/api/office/giving', body);
    onDone();
  });
  const bind = (field: 'title' | 'about' | 'goal' | 'suggested' | 'endsAt') => ({ value: form[field], onChange: (event: { target: { value: string } }) => setForm({ ...form, [field]: event.target.value }), error: save.fieldErrors[field] ?? save.fieldErrors[`${field}.0`] });
  return (
    <Dialog open onClose={onClose} title={appeal ? 'Edit appeal' : 'New appeal'} footer={<><Button variant="ghost" onClick={onClose}>Never mind</Button><Button loading={save.pending} onClick={() => save.run()}>{appeal ? 'Save' : 'Save as a draft'}</Button></>}>
      {save.error && !Object.keys(save.fieldErrors).length && <Banner variant="danger">{save.error}</Banner>}
      <Input label="What it is for" maxLength={100} placeholder="New library" {...bind('title')} />
      <Textarea label="Tell people about it" optional rows={5} maxLength={4000} hint="What changes when you reach it, and who it helps." {...bind('about')} />
      <div className={styles.two}>
        <Input label="Target, ₹" optional inputMode="decimal" {...bind('goal')} />
        <Input label="Last day" optional type="date" {...bind('endsAt')} />
      </div>
      <Input label="Amounts to suggest, ₹" optional hint="Up to five, with commas between." {...bind('suggested')} />
      <Select label="Kind of gift" value={form.giftType} onChange={(event) => setForm({ ...form, giftType: event.target.value as GiftType })} options={GIFT_TYPES.map((type) => ({ value: type, label: GIFT_TYPE_META[type].label }))} hint={`${GIFT_TYPE_META[form.giftType].hint} It goes on receipts and the tax statement, so ask your accountant.`} error={save.fieldErrors.giftType} />
      <Switch checked={form.wall} onChange={(wall) => setForm({ ...form, wall })} label="List people who gave" hint="Only those who say yes, and never the amount." />
      <Switch checked={form.contest} onChange={(contest) => setForm({ ...form, contest })} label="Batch against batch" hint="Shows the share of each batch that has given." />
      {foreign && <Switch checked={form.foreign} onChange={(on) => setForm({ ...form, foreign: on })} label="Take gifts from foreign citizens" hint="Into your FCRA account." />}
      {save.fieldErrors.foreign && <Banner variant="danger">{save.fieldErrors.foreign}</Banner>}
    </Dialog>
  );
}
