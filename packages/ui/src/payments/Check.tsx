'use client';

import { useState } from 'react';
import { Download } from 'lucide-react';
import type { PaymentRow, Reconciliation } from '@campus/core/payments/office';
import { inRupees } from '@campus/core/payments/paise';
import Button from '../Button';
import ButtonLink from '../ButtonLink';
import { Banner } from '../Display';
import { Input, Select } from '../Field';
import { api } from '../client/api';
import { useAction } from '../client/hooks';
import styles from './payments.module.css';

const day = (date: Date) => date.toLocaleDateString('en-CA');
const DAY = 86_400_000;

/** Both days counted: up to the end of the second one. */
function period(from: string, to: string) {
  const end = new Date(`${to}T00:00:00`);
  end.setDate(end.getDate() + 1);
  return { from: new Date(`${from}T00:00:00`).toISOString(), to: end.toISOString() };
}

export default function Check({ path, connected, foreign }: { path: string; connected: boolean; foreign: boolean }) {
  const [from, setFrom] = useState(() => day(new Date(Date.now() - 30 * DAY)));
  const [to, setTo] = useState(() => day(new Date()));
  const [result, setResult] = useState<Reconciliation | null>(null);
  const [fund, setFund] = useState('main');
  const ready = Boolean(from && to);
  const check = useAction(async () => setResult(await api.post<Reconciliation>(`${path}/check`, { ...period(from, to), fund })));
  return (
    <div className={styles.narrow}>
      <section className={styles.card} aria-labelledby="check">
        <div>
          <h2 id="check" className={styles.section}>Check against Razorpay</h2>
          <p className={styles.hint}>Compares every payment in your Razorpay account with what is here. Anything that was paid and never reached us is put right as it goes.</p>
        </div>
        <div className={styles.two}>
          <Input label="From" type="date" value={from} max={to} onChange={(event) => setFrom(event.target.value)} />
          <Input label="To" type="date" value={to} min={from} onChange={(event) => setTo(event.target.value)} error={check.fieldErrors.to} />
        </div>
        {foreign && <Select label="Account" value={fund} onChange={(event) => setFund(event.target.value)} options={[{ value: 'main', label: 'Main account' }, { value: 'foreign', label: 'FCRA account' }]} hint="The download covers both." />}
        {check.error && !check.fieldErrors.to && <Banner variant="danger">{check.error}</Banner>}
        <div className="row gap-2 wrap">
          <Button loading={check.pending} disabled={!connected || !ready} onClick={() => check.run()}>Check</Button>
          {ready && <ButtonLink plain href={`${path}/file?${new URLSearchParams(period(from, to))}`} download variant="secondary" icon={<Download size={15} />}>Download for your accountant</ButtonLink>}
        </div>
      </section>
      <div role="status">{result && <Result result={result} />}</div>
    </div>
  );
}

function Result({ result: { matched, fixed, elsewhere, missing } }: { result: Reconciliation }) {
  return (
    <section className={styles.card} aria-label="What the check found">
      <Banner variant={missing.length ? 'warning' : 'success'} title={missing.length ? 'Some need a look' : 'Everything matches'}>
        {matched.count === 0 ? 'No payments in that time.' : `${matched.count} matched, ${inRupees(matched.amount)} in all. Razorpay kept ${inRupees(matched.fees)} in fees.`}
      </Banner>
      {fixed.length > 0 && <Rows title="Put right just now" rows={fixed} />}
      {missing.length > 0 && <Rows title="Marked paid here, and not in Razorpay’s list" rows={missing} />}
      {elsewhere.count > 0 && <p className={styles.hint}>{elsewhere.count} more in your Razorpay account did not come from here, {inRupees(elsewhere.amount)} in all. That is normal if you use it for other things.</p>}
    </section>
  );
}

function Rows({ title, rows }: { title: string; rows: PaymentRow[] }) {
  return <div><h3 className={styles.section}>{title}</h3><ul className={`${styles.hint} ${styles.plain}`}>{rows.map((row) => <li key={row.id}>{row.name}, {row.description}, {inRupees(row.amount)}{row.reference && `, ${row.reference}`}</li>)}</ul></div>;
}
