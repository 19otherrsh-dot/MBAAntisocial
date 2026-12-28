'use client';

import { useState } from 'react';
import { Plus } from 'lucide-react';
import type { BillingDesk } from '@campus/core/billing/office';
import type { StandingState } from '@campus/core/billing/standing';
import { GST_RATES } from '@campus/core/payments/gst';
import { inRupees, toPaise } from '@campus/core/payments/paise';
import { PLAN_IDS, PLANS } from '@campus/core/plans/registry';
import { formatDate, pluralise } from '@campus/core/utils';
import LoadProblem from '@campus/ui/LoadProblem';
import Button from '@campus/ui/Button';
import ButtonLink from '@campus/ui/ButtonLink';
import Dialog from '@campus/ui/Dialog';
import { Banner, Chip, Segmented } from '@campus/ui/Display';
import { Checkbox, Input, Select, Textarea } from '@campus/ui/Field';
import { useToast } from '@campus/ui/Toast';
import { api } from '@campus/ui/client/api';
import { useAction, useApiQuery } from '@campus/ui/client/hooks';
import PaymentsDesk from '@campus/ui/payments/PaymentsDesk';
import styles from '@campus/ui/payments/payments.module.css';
import { useConfirm } from '@campus/ui/useConfirm';

const PATH = '/api/platform/billing';
type Section = 'colleges' | 'prices' | 'payments' | 'rules';
type Desk = { desk: BillingDesk; onChanged: () => void };

/** What colleges pay for the platform: prices, who owes what, and the money itself. */
export default function Billing() {
  const { data: desk, error, refetch } = useApiQuery<BillingDesk>(PATH);
  const [section, setSection] = useState<Section>('colleges');
  if (error) return <LoadProblem error={error} />;
  if (!desk) return <div className="skeleton" style={{ height: 420 }} />;
  return (
    <div className={styles.stack}>
      <Charging desk={desk} onChanged={refetch} />
      <Segmented<Section> ariaLabel="Billing section" value={section} onChange={setSection} options={[{ value: 'colleges', label: 'Colleges' }, { value: 'prices', label: 'Prices' }, { value: 'payments', label: 'Payments' }, { value: 'rules', label: 'Bank and rules' }]} />
      {section === 'colleges' && <><Transfers desk={desk} onChanged={refetch} /><Standings desk={desk} /></>}
      {section === 'prices' && <Prices desk={desk} onChanged={refetch} />}
      {section === 'payments' && <PaymentsDesk path={`${PATH}/payments`} purposes={['plan']} sells={[['plan', 'plans']]} empty="What colleges pay for their plans shows up here, with invoices." />}
      {section === 'rules' && <Rules desk={desk} onChanged={refetch} />}
    </div>
  );
}

function Charging({ desk, onChanged }: Desk) {
  const { confirm, dialog } = useConfirm();
  const on = Boolean(desk.rules.openedAt);
  const flip = useAction(async () => {
    const sure = on
      ? await confirm({ title: 'Stop charging?', body: 'Every college becomes free, and any on hold come back at once. Plans already paid for are kept on record.', confirmLabel: 'Stop charging', destructive: true })
      : await confirm({ title: 'Start charging?', body: `Colleges on a trial are asked to choose a plan before it ends. Ones whose trial is already over get ${desk.rules.graceDays} days from today. Colleges you have not put on a trial are not asked for anything.`, confirmLabel: 'Start charging' });
    if (!sure) return;
    await api.patch(PATH, { action: 'open', on: !on });
    onChanged();
  });
  return (
    <section className={styles.card} aria-label="Charging">
      <div className={styles.cardHead}>
        <div><h2 className={styles.section}>{on ? `Charging since ${formatDate(desk.rules.openedAt!)}` : 'Nobody is being charged'}</h2>{!on && <p className={styles.hint}>Set your prices, what your invoices say, and at least one way to pay. Then start.</p>}</div>
        <Button variant={on ? 'ghost' : 'primary'} loading={flip.pending} onClick={() => flip.run()}>{on ? 'Stop charging' : 'Start charging'}</Button>
      </div>
      {flip.error && <Banner variant="warning">{flip.error}</Banner>}
      {dialog}
    </section>
  );
}

const STATE: Record<StandingState, { label: string; tone: 'teal' | 'amber' | 'rose' | 'slate' }> = {
  free: { label: 'Free', tone: 'slate' }, trial: { label: 'Trial', tone: 'teal' }, paid: { label: 'Paid', tone: 'teal' }, grace: { label: 'Ended', tone: 'amber' }, limited: { label: 'On hold', tone: 'rose' },
};
/** Whoever needs a call first. */
const URGENT: readonly StandingState[] = ['limited', 'grace', 'trial', 'paid', 'free'];

function Standings({ desk }: { desk: BillingDesk }) {
  const free = desk.colleges.filter(({ state }) => state === 'free').length;
  const rows = desk.colleges.filter(({ state }) => state !== 'free').sort((a, b) => URGENT.indexOf(a.state) - URGENT.indexOf(b.state) || String(a.endsAt).localeCompare(String(b.endsAt)));
  return (
    <section className={styles.stack} aria-labelledby="standings">
      <h2 id="standings" className={styles.section}>Where each college stands</h2>
      {rows.length > 0 && <div className={styles.tableWrap}>
        <table className={`${styles.table} ${styles.cards}`}>
          <thead><tr><th scope="col">College</th><th scope="col">Standing</th><th scope="col">Plan</th><th scope="col">Until</th></tr></thead>
          <tbody>
            {rows.map((college) => (
              <tr key={college.id}>
                <td><strong>{college.name}</strong> {!college.open && <Chip>Paused</Chip>}</td>
                <td><Chip tone={STATE[college.state].tone}>{STATE[college.state].label}</Chip></td>
                <td>{college.plan ?? ''}{college.unpaidApps.map((app) => <span key={app} className={styles.hint} style={{ display: 'block' }}>Still has the {app} app open, which this does not cover. Close it under Colleges, Edit, once you have told them.</span>)}</td>
                <td>{college.endsAt && formatDate(college.endsAt)}{college.state === 'grace' && <span className={styles.hint} style={{ display: 'block' }}>On hold from {formatDate(college.limitedAt!)}</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>}
      {free > 0 && <p>{pluralise(free, rows.length ? 'more college' : 'college')} {free === 1 ? 'is' : 'are'} free. A college is asked to pay only once you have put it on a pilot, under Colleges.</p>}
      <p className={styles.hint}>A college on hold can still sign in, read and download everything. Nobody new can join, and bulk email, uploads and AI are off. To give one longer, extend its pilot on the Colleges page.</p>
    </section>
  );
}

function Transfers({ desk, onChanged }: Desk) {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [matching, setMatching] = useState<BillingDesk['asked'][number] | null>(null);
  const act = useAction(async (action: 'invoice' | 'let_go', bill: BillingDesk['asked'][number]) => {
    const sure = action === 'invoice'
      ? await confirm({ title: 'Send the tax invoice now?', body: 'Some colleges cannot pay without it. The tax on it is due to the government whether or not they pay, unless you cancel it.', confirmLabel: 'Send it' })
      : await confirm({ title: `Cancel ${bill.college}’s bill?`, body: bill.invoice ? `Invoice ${bill.invoice} is cancelled with a credit note.` : 'They can choose a plan again.', confirmLabel: 'Cancel the bill', destructive: true });
    if (!sure) return;
    await api.patch(PATH, { action, id: bill.id });
    toast.success(action === 'invoice' ? 'Sent' : 'Cancelled');
    onChanged();
  });
  if (desk.asked.length === 0) return null;
  return (
    <section className={styles.stack} aria-labelledby="transfers">
      <h2 id="transfers" className={styles.section}>Transfers to look out for</h2>
      {act.error && <Banner variant="danger">{act.error}</Banner>}
      {desk.asked.map((bill) => (
        <article key={bill.id} className={styles.card} aria-label={bill.college}>
          <div className={styles.cardHead}>
            <div><h3 className={styles.section}>{bill.college}</h3><p className={styles.hint}>{bill.description}. Asked for by {bill.by} on {formatDate(bill.at)}. {bill.email}</p></div>
            <strong>{inRupees(bill.amount)}</strong>
          </div>
          <div className="row gap-2 wrap">
            <Button size="sm" aria-label={`The money from ${bill.college} has arrived`} onClick={() => setMatching(bill)}>It has arrived</Button>
            {bill.invoice ? <Chip outline>Invoice {bill.invoice} sent</Chip> : <><ButtonLink href={`/bills/${bill.id}`} size="sm" variant="secondary">Proforma</ButtonLink><Button size="sm" variant="ghost" onClick={() => act.run('invoice', bill)}>Send tax invoice first</Button></>}
            <Button size="sm" variant="ghost" onClick={() => act.run('let_go', bill)}>Cancel</Button>
          </div>
        </article>
      ))}
      {matching && <Received bill={matching} onClose={() => setMatching(null)} onDone={() => { setMatching(null); onChanged(); }} />}
      {dialog}
    </section>
  );
}

function Received({ bill, onClose, onDone }: { bill: BillingDesk['asked'][number]; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const today = new Date().toLocaleDateString('en-CA');
  const [form, setForm] = useState({ reference: '', at: today, withheld: '' });
  const kept = form.withheld.trim() ? toPaise(form.withheld) : 0;
  const save = useAction(async () => {
    await api.patch(PATH, { action: 'received', id: bill.id, received: { reference: form.reference, at: form.at === today ? new Date().toISOString() : new Date(`${form.at}T12:00:00`).toISOString(), withheld: kept ?? -1 } });
    toast.success('Their plan has started');
    onDone();
  });
  const bind = (field: keyof typeof form) => ({ value: form[field], onChange: (event: { target: { value: string } }) => setForm({ ...form, [field]: event.target.value }), error: save.fieldErrors[`received.${field}`] ?? save.fieldErrors[field] });
  return (
    <Dialog open onClose={onClose} title={`Money from ${bill.college}`} description={`${bill.description}, ${inRupees(bill.amount)}.`} footer={<><Button variant="ghost" onClick={onClose}>Not yet</Button><Button loading={save.pending} onClick={() => save.run()}>Start their plan</Button></>}>
      {save.error && !Object.keys(save.fieldErrors).length && <Banner variant="danger">{save.error}</Banner>}
      <Input label="Transfer reference" maxLength={80} hint="From your bank statement." {...bind('reference')} />
      <Input label="Arrived on" type="date" max={today} {...bind('at')} />
      <Input label="Tax they kept back, ₹" optional inputMode="decimal" hint={`If they deducted TDS, enter it here. Your bank should then show ${inRupees(bill.amount - (kept ?? 0))}.`} {...bind('withheld')} />
    </Dialog>
  );
}

function Prices({ desk, onChanged }: Desk) {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [adding, setAdding] = useState(false);
  const close = useAction(async (id: string, name: string) => {
    if (!(await confirm({ title: `Close “${name}”?`, body: 'Nobody new can choose it. Colleges that have it keep it until it ends. To change a price, close it and add another.', confirmLabel: 'Close it', destructive: true }))) return;
    await api.patch(PATH, { action: 'close_price', id });
    toast.success('Closed');
    onChanged();
  });
  return (
    <section className={styles.stack} aria-labelledby="prices">
      <div className={styles.cardHead}><h2 id="prices" className={styles.section}>What colleges can buy</h2><Button size="sm" variant="secondary" icon={<Plus size={15} />} onClick={() => setAdding(true)}>Add a price</Button></div>
      {close.error && <Banner variant="danger">{close.error}</Banner>}
      {desk.offerings.length === 0 && <p className={styles.hint}>None yet. A price is for one year, for one or both apps, with a set of limits.</p>}
      <div className={styles.plans}>
        {desk.offerings.map((offering) => (
          <article key={offering.id} className={styles.card} aria-label={offering.name}>
            <div><h3 className={styles.section}>{offering.name}</h3><p><span className={styles.price}>{inRupees(offering.price)}</span> <span className={styles.hint}>a year{desk.rate > 0 && `, ${inRupees(offering.total)} with GST`}</span></p></div>
            <p className={styles.hint}>{PLANS[offering.plan as keyof typeof PLANS]?.label} limits, for {[offering.apps.student && 'the student app', offering.apps.alumni && 'the alumni app'].filter(Boolean).join(' and ')}</p>
            {offering.college && <div><Chip tone="amber">Only for {offering.college}</Chip></div>}
            {offering.about && <p className={styles.hint}>{offering.about}</p>}
            <div style={{ marginTop: 'auto' }}><Button size="sm" variant="ghost" aria-label={`Close ${offering.name}`} onClick={() => close.run(offering.id, offering.name)}>Close</Button></div>
          </article>
        ))}
      </div>
      {adding && <NewPrice desk={desk} onClose={() => setAdding(false)} onDone={() => { setAdding(false); onChanged(); }} />}
      {dialog}
    </section>
  );
}

function NewPrice({ desk, onClose, onDone }: { desk: BillingDesk; onClose: () => void; onDone: () => void }) {
  const [form, setForm] = useState({ name: '', price: '', plan: 'standard', about: '', college: '' });
  const [apps, setApps] = useState({ student: true, alumni: true });
  const save = useAction(async () => {
    await api.patch(PATH, { action: 'add_price', offering: { ...form, apps, price: toPaise(form.price) ?? 0, college: form.college || null } });
    onDone();
  });
  const bind = (field: keyof typeof form) => ({ value: form[field], onChange: (event: { target: { value: string } }) => setForm({ ...form, [field]: event.target.value }), error: save.fieldErrors[`offering.${field}`] });
  return (
    <Dialog open onClose={onClose} title="Add a price" footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={save.pending} onClick={() => save.run()}>Add it</Button></>}>
      {save.error && !Object.keys(save.fieldErrors).length && <Banner variant="danger">{save.error}</Banner>}
      <Input label="Name" maxLength={60} placeholder="Both apps" {...bind('name')} />
      <Input label="Price for a year, ₹" inputMode="numeric" hint={desk.rate > 0 ? `Before GST. ${desk.rate}% is added.` : 'No GST is added, because you have not entered a GSTIN.'} {...bind('price')} />
      <Select label="Limits" options={PLAN_IDS.map((id) => ({ value: id, label: PLANS[id].label }))} hint="How many members, records and emails it covers." {...bind('plan')} />
      <Checkbox label="Student app" checked={apps.student} onChange={(student) => setApps({ ...apps, student })} />
      <Checkbox label="Alumni app" checked={apps.alumni} onChange={(alumni) => setApps({ ...apps, alumni })} error={save.fieldErrors['offering.apps']} />
      <Select label="Who can choose it" options={[{ value: '', label: 'Every college' }, ...desk.colleges.map(({ key, name }) => ({ value: key, label: `Only ${name}` }))]} hint="For a price you have agreed with one college." {...bind('college')} />
      <Textarea label="What it includes" optional rows={3} maxLength={400} {...bind('about')} />
    </Dialog>
  );
}

function Rules({ desk: { rules }, onChanged }: Desk) {
  const toast = useToast();
  const [form, setForm] = useState({ gstRate: String(rules.gstRate), graceDays: String(rules.graceDays), payWithinDays: String(rules.payWithinDays), contact: rules.contact });
  const [bank, setBank] = useState(rules.bank);
  const save = useAction(async () => {
    await api.patch(PATH, { action: 'rules', rules: { ...form, gstRate: Number(form.gstRate), bank } });
    toast.success('Saved');
    onChanged();
  });
  const bind = (field: keyof typeof form) => ({ value: form[field], onChange: (event: { target: { value: string } }) => setForm({ ...form, [field]: event.target.value }), error: save.fieldErrors[`rules.${field}`] });
  const bindBank = (field: keyof typeof bank) => ({ value: bank[field], onChange: (event: { target: { value: string } }) => setBank({ ...bank, [field]: event.target.value }), error: save.fieldErrors[`rules.bank.${field}`] });
  return (
    <form className={`${styles.card} ${styles.narrow}`} noValidate onSubmit={(event) => { event.preventDefault(); void save.run(); }}>
      <div><h2 className={styles.section}>Bank transfers</h2><p className={styles.hint}>Most colleges pay this way. It goes on their proforma invoice, so check it twice. Leave it empty to take only online payments.</p></div>
      {save.error && !Object.keys(save.fieldErrors).length && <Banner variant="danger">{save.error}</Banner>}
      <div className={styles.two}>
        <Input label="Account name" optional maxLength={120} {...bindBank('name')} />
        <Input label="Account number" optional inputMode="numeric" maxLength={20} {...bindBank('account')} />
        <Input label="IFSC" optional maxLength={11} spellCheck={false} {...bindBank('ifsc')} />
        <Input label="Bank" optional maxLength={120} {...bindBank('bank')} />
      </div>
      <h2 className={styles.section}>Rules</h2>
      <div className={styles.two}>
        <Input label="Days to pay by transfer" inputMode="numeric" hint="A college that has asked to pay is not held back meanwhile." {...bind('payWithinDays')} />
        <Input label="Days of grace" inputMode="numeric" hint="After a trial or plan ends, before anything is held back." {...bind('graceDays')} />
        <Select label="GST on plans" options={GST_RATES.map((rate) => ({ value: String(rate), label: `${rate}%` }))} hint="Added only once you have entered a GSTIN, under Payments, Setup. Ask your accountant." {...bind('gstRate')} />
        <Input label="Questions go to" optional type="email" {...bind('contact')} />
      </div>
      <div><Button type="submit" loading={save.pending}>Save</Button></div>
    </form>
  );
}
