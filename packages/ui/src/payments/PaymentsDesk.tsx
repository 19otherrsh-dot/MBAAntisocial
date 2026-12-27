'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ReceiptText, Search } from 'lucide-react';
import type { PaymentPurpose } from '@campus/core/models/Payment';
import type { PaymentList, PaymentRow } from '@campus/core/payments/office';
import { inRupees } from '@campus/core/payments/paise';
import type { PaymentSetup } from '@campus/core/payments/account';
import { formatDate } from '@campus/core/utils';
import Button from '../Button';
import { Banner, Chip, EmptyState, Segmented, Stat } from '../Display';
import { Input, Select } from '../Field';
import { api } from '../client/api';
import { useApiQuery, useDebounced } from '../client/hooks';
import { useButtonAction } from '../client/useButtonAction';
import Check from './Check';
import { invoiceTitle, PURPOSE, REFUND_STATE, WAY } from './labels';
import Refund from './Refund';
import Setup from './Setup';
import styles from './payments.module.css';

type Section = 'list' | 'check' | 'setup';
export interface DeskProps {
  /** Where this account's payments are served from. */
  path: string;
  /** What comes in through it, as filters. */
  purposes: readonly PaymentPurpose[];
  sells: React.ComponentProps<typeof Setup>['sells'];
  /** Shown while there are no payments. */
  empty: string;
}

/** Everything about money coming in to one place: what came, checking it, and where it goes. */
export default function PaymentsDesk({ path, purposes, sells, empty }: DeskProps) {
  const { data: setup, error, mutate } = useApiQuery<PaymentSetup>(`${path}/setup`);
  const [chosen, setChosen] = useState<Section | null>(null);
  // Swapped in place, and staying put. Loading it afresh, or moving on now that there is an account, would take away the webhook secret, which is shown once.
  const update = async () => {
    setChosen('setup');
    const now = await api.get<PaymentSetup>(`${path}/setup`);
    mutate(() => now);
  };
  // Nothing to look at until it is set up, so that is where to start.
  const section = chosen ?? (setup && !setup.account ? 'setup' : 'list');
  return (
    <>
      {error && <Banner variant="danger">{error}</Banner>}
      {!setup && !error && <div className="skeleton" style={{ height: 320 }} />}
      {setup && (
        <div className={styles.stack}>
          {setup.account && !setup.account.live && <Banner variant="warning" title="Test keys">Payments are for practice, and no real money moves. Connect your live keys when you are ready.</Banner>}
          {setup.unfinished > 0 && <Banner variant="warning">{setup.unfinished === 1 ? 'One payment is' : `${setup.unfinished} payments are`} paid but still being worked through. This normally sorts itself out within an hour.</Banner>}
          <Segmented<Section> ariaLabel="Section" value={section} onChange={setChosen} options={[{ value: 'list', label: 'Payments' }, { value: 'check', label: 'Check and export' }, { value: 'setup', label: 'Setup' }]} />
          {section === 'list' && <List path={path} purposes={purposes} empty={empty} />}
          {section === 'check' && <Check path={path} connected={Boolean(setup.account)} foreign={Boolean(setup.foreign)} />}
          {section === 'setup' && <Setup path={`${path}/setup`} setup={setup} sells={sells} onChanged={update} />}
        </div>
      )}
    </>
  );
}

function List({ path, purposes, empty }: Pick<DeskProps, 'path' | 'purposes' | 'empty'>) {
  const [q, setQ] = useState('');
  const [purpose, setPurpose] = useState('');
  const [status, setStatus] = useState('paid');
  const [refunding, setRefunding] = useState<PaymentRow | null>(null);
  const query = { q: useDebounced(q.trim()), purpose, status, limit: 25 };
  const { data, error, mutate, refetch } = useApiQuery<PaymentList>(path, query);
  const more = useButtonAction(async () => {
    const next = await api.get<PaymentList>(path, { ...query, page: data!.pagination.page + 1 });
    mutate((current) => ({ ...next, payments: [...current.payments, ...next.payments] }));
  });
  return (
    <>
      {data && (
        <div className={styles.stats}>
          <Stat value={inRupees(data.totals.taken)} label="Taken" />
          <Stat value={inRupees(data.totals.refunded)} label="Refunded" />
          <Stat value={inRupees(data.totals.taken - data.totals.refunded)} label="Kept" meta="before Razorpay’s fees" />
        </div>
      )}
      <div className={styles.filters}>
        <Input label="Search" type="search" icon={<Search size={15} />} placeholder="Name, email or payment number" value={q} onChange={(event) => setQ(event.target.value)} />
        {purposes.length > 1 && <Select label="For" value={purpose} onChange={(event) => setPurpose(event.target.value)} options={[{ value: '', label: 'Everything' }, ...purposes.map((value) => ({ value, label: PURPOSE[value] }))]} />}
        <Select label="Show" value={status} onChange={(event) => setStatus(event.target.value)} options={[{ value: 'paid', label: 'Paid' }, { value: 'refunded', label: 'Refunded' }, { value: 'waiting', label: 'Not finished' }]} />
      </div>
      {error && <Banner variant="danger">{error}</Banner>}
      {!data && !error && <div className="skeleton" style={{ height: 200 }} />}
      {data?.payments.length === 0 && <EmptyState art={<ReceiptText size={28} />} title="No payments here" body={empty} />}
      {data && data.payments.length > 0 && (
        <div className={styles.tableWrap}>
          <table className={`${styles.table} ${styles.cards}`}>
            <thead><tr><th scope="col">Who</th><th scope="col">For</th><th scope="col">Amount</th><th scope="col">When</th><th scope="col">Papers</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {data.payments.map((payment) => (
                <tr key={payment.id}>
                  <td><strong>{payment.billedTo || payment.name}</strong><br /><span className={styles.hint}>{payment.email}</span></td>
                  <td>{payment.description} <Chip outline>{PURPOSE[payment.purpose]}</Chip></td>
                  <td>
                    {inRupees(payment.amount)} {!payment.live && <Chip tone="amber">Test</Chip>} {payment.fund === 'foreign' && <Chip outline>FCRA</Chip>}
                    {payment.refunds.map((refund) => <span key={refund.id} className={styles.hint} style={{ display: 'block' }} title={refund.reason}>{REFUND_STATE[refund.status]}: {inRupees(refund.amount)}{refund.status === 'failed' && refund.error ? `. ${refund.error}` : ''}</span>)}
                  </td>
                  <td>{formatDate(payment.at)}{payment.method && <span className={styles.hint} style={{ display: 'block' }}>{WAY[payment.method] ?? payment.method}</span>}</td>
                  <td>{payment.invoices.map((invoice) => <Link key={invoice.id} href={`/invoices/${invoice.id}`} className={styles.link} style={{ display: 'block' }} title={invoiceTitle(invoice.kind, payment.purpose === 'gift')}>{invoice.number}</Link>)}</td>
                  <td><div className={styles.rowActions}>{payment.refundable > 0 && <Button size="sm" variant="ghost" aria-label={`Refund ${payment.billedTo || payment.name}`} onClick={() => setRefunding(payment)}>Refund</Button>}</div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data?.pagination.hasMore && <Button variant="secondary" loading={more.pending} onClick={() => more.run()}>Show more</Button>}
      {refunding && <Refund path={path} payment={refunding} onClose={() => setRefunding(null)} onDone={() => { setRefunding(null); refetch(); }} />}
    </>
  );
}
