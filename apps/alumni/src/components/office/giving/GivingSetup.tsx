'use client';

import { useState } from 'react';
import Link from 'next/link';
import type { GivingSetup as SetupData } from '@campus/core/giving/office';
import type { PaymentSetup } from '@campus/core/payments/account';
import { LAW } from '@campus/core/giving/law';
import { formatDate } from '@campus/core/utils';
import LoadProblem from '@campus/ui/LoadProblem';
import Button from '@campus/ui/Button';
import ButtonLink from '@campus/ui/ButtonLink';
import { Banner, Chip } from '@campus/ui/Display';
import { Input, Switch } from '@campus/ui/Field';
import { useToast } from '@campus/ui/Toast';
import { api } from '@campus/ui/client/api';
import { useAction, useApiQuery } from '@campus/ui/client/hooks';
import { Account } from '@campus/ui/payments/Setup';
import styles from '@/app/(app)/app.module.css';

export default function GivingSetup({ setup, onChanged }: { setup: SetupData; onChanged: () => void }) {
  return (
    <div className={styles.narrow}>
      {(!setup.account || !setup.receipts) && <Banner variant="warning">First connect Razorpay and say what receipts should have on them, under <Link href="/office/payments" className={styles.postLink}>Payments, Setup</Link>.</Banner>}
      <Details setup={setup} onChanged={onChanged} />
      <Accountant setup={setup} onChanged={onChanged} />
      <Foreign fcra={setup.fcra} />
    </div>
  );
}

function Details({ setup, onChanged }: { setup: SetupData; onChanged: () => void }) {
  const toast = useToast();
  const [form, setForm] = useState({ pan: setup.pan, approval: setup.approval, approvedUntil: setup.approvedUntil ? new Date(setup.approvedUntil).toLocaleDateString('en-CA') : '', fcra: setup.fcra, extra: setup.extra, auto: setup.auto });
  const save = useAction(async () => {
    await api.patch('/api/office/giving/setup', { ...form, approvedUntil: form.approvedUntil ? new Date(`${form.approvedUntil}T23:59:59`).toISOString() : null });
    toast.success('Saved');
    onChanged();
  });
  const bind = (field: 'pan' | 'approval' | 'approvedUntil' | 'fcra' | 'extra') => ({ value: form[field], onChange: (event: { target: { value: string } }) => setForm({ ...form, [field]: event.target.value }), error: save.fieldErrors[field] });
  return (
    <form className={styles.card} noValidate onSubmit={(event) => { event.preventDefault(); void save.run(); }}>
      <div><h2 className={styles.section}>What donation receipts need</h2><p className={styles.hint}>Your accountant has all of this.</p></div>
      {save.error && !Object.keys(save.fieldErrors).length && <Banner variant="danger">{save.error}</Banner>}
      <Input label="Your college’s PAN" maxLength={10} spellCheck={false} hint="Of the trust, society or company that receives the money." {...bind('pan')} />
      <div className={styles.two}>
        <Input label="Approval number for tax deductions" optional maxLength={100} spellCheck={false} hint={`Under section ${LAW.section}, once section 80G. Without it, receipts say there is no deduction.`} {...bind('approval')} />
        <Input label="Approved until" optional type="date" {...bind('approvedUntil')} />
      </div>
      <Input label="FCRA registration number" optional maxLength={40} spellCheck={false} hint="Only if your college is registered to take foreign gifts." {...bind('fcra')} />
      <Input label="Anything else for the receipt" optional maxLength={300} {...bind('extra')} />
      <Switch checked={form.auto} onChange={(auto) => setForm({ ...form, auto })} label="Let donors’ banks send regular gifts by themselves" hint="Razorpay has to switch on Subscriptions for your account first. Until then, donors are reminded instead. In Razorpay, also tick subscription.charged on your webhook." />
      {save.fieldErrors.auto && <Banner variant="danger">{save.fieldErrors.auto}</Banner>}
      <div><Button type="submit" loading={save.pending}>Save</Button></div>
    </form>
  );
}

function Accountant({ setup, onChanged }: { setup: SetupData; onChanged: () => void }) {
  const toast = useToast();
  const [accountant, setAccountant] = useState('');
  const mark = useAction(async () => {
    await api.post('/api/office/giving/setup', { accountant });
    toast.success('Noted');
    onChanged();
  });
  return (
    <section className={styles.card} aria-labelledby="accountant">
      <div className={styles.cardHead}><h2 id="accountant" className={styles.section}>Your accountant’s check</h2>{setup.checked && <Chip tone="teal">Checked</Chip>}</div>
      <p className={styles.hint}>Tax rules on donations change, and a wrong receipt is your college’s problem. With real money, appeals can only open once an accountant has looked at a sample. Changing the details above asks for it again.</p>
      <div><ButtonLink plain href="/sample-receipt" target="_blank" rel="noopener" variant="secondary">See a sample receipt</ButtonLink></div>
      {setup.checked
        ? <p>{setup.checked.accountant} looked at it. Noted by {setup.checked.name} on {formatDate(setup.checked.at)}.</p>
        : (
          <form className={styles.stack} onSubmit={(event) => { event.preventDefault(); void mark.run(); }}>
            {mark.error && !Object.keys(mark.fieldErrors).length && <Banner variant="danger">{mark.error}</Banner>}
            <Input label="Who looked at it" maxLength={120} placeholder="Name and firm" value={accountant} onChange={(event) => setAccountant(event.target.value)} error={mark.fieldErrors.accountant} />
            <div><Button type="submit" loading={mark.pending} disabled={accountant.trim().length < 2}>They say it is right</Button></div>
          </form>
        )}
    </section>
  );
}

function Foreign({ fcra }: { fcra: string }) {
  const { data, error, mutate } = useApiQuery<PaymentSetup>(fcra ? '/api/office/payments/setup' : null);
  if (!fcra) return null;
  if (!data) return <LoadProblem error={error} />;
  // Swapped in place, so that the webhook secret stays on screen: it is shown once.
  const update = async () => { const now = await api.get<PaymentSetup>('/api/office/payments/setup'); mutate(() => now); };
  return (
    <Account
      path="/api/office/giving/foreign" account={data.foreign} title="Account for foreign gifts" onChanged={update}
      about="The law has these arrive in your designated FCRA account at State Bank of India, New Delhi Main Branch, and nowhere else. Open a second Razorpay account that pays into it, and connect that one here. Never your main one."
    />
  );
}
