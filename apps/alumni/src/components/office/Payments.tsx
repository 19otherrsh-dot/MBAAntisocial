'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ReceiptText, Search } from 'lucide-react';
import type { PaymentList, PaymentRow } from '@campus/core/payments/office';
import { inRupees } from '@campus/core/payments/paise';
import type { PaymentSetup } from '@campus/core/payments/account';
import { formatDate } from '@campus/core/utils';
import Button from '@campus/ui/Button';
import { Banner, Chip, EmptyState, Segmented, Stat } from '@campus/ui/Display';
import { Input, Select } from '@campus/ui/Field';
import { api } from '@campus/ui/client/api';
import { useAction, useApiQuery, useDebounced } from '@campus/ui/client/hooks';
import styles from '@/app/(app)/app.module.css';
import { INVOICE_TITLE } from '../invoice-title';
import { REFUND_STATE } from '../refund-state';
import Check from './payments/Check';
import Refund from './payments/Refund';
import Setup from './payments/Setup';
import Head from './Head';

const SETUP = '/api/office/payments/setup';
type Section = 'list' | 'check' | 'setup';

export default function Payments() {
  const { data: setup, error, mutate } = useApiQuery<PaymentSetup>(SETUP);
  // Swapped in place. Loading it afresh would take the screen down, and with it the webhook secret, which is shown once.
  const update = async () => { const now = await api.get<PaymentSetup>(SETUP); mutate(() => now); };
  const [chosen, setChosen] = useState<Section | null>(null);
  // Nothing to look at until it is set up, so that is where to start.
  const section = chosen ?? (setup && !setup.account ? 'setup' : 'list');
  return (
    <>
      <Head title="Payments" body="Tickets and memberships, paid into your college’s own Razorpay account." />
      {error && <Banner variant="danger">{error}</Banner>}
      {!setup && !error && <div className="skeleton" style={{ height: 320 }} />}
      {setup && (
        <div className={styles.stack}>
          {setup.account && !setup.account.live && <Banner variant="warning" title="Test keys">Payments are for practice, and no real money moves. Connect your live keys when you are ready.</Banner>}
          {setup.unfinished > 0 && <Banner variant="warning">{setup.unfinished === 1 ? 'One payment is' : `${setup.unfinished} payments are`} paid but still being worked through. This normally sorts itself out within an hour.</Banner>}
          <Segmented<Section> ariaLabel="Section" value={section} onChange={setChosen} options={[{ value: 'list', label: 'Payments' }, { value: 'check', label: 'Check and export' }, { value: 'setup', label: 'Setup' }]} />
          {section === 'list' && <List />}
          {section === 'check' && <Check connected={Boolean(setup.account)} />}
          {section === 'setup' && <Setup setup={setup} onChanged={update} />}
        </div>
      )}
    </>
  );
}

const PURPOSE = { event: 'Tickets', dues: 'Memberships' } as const;

function List() {
  const [q, setQ] = useState('');
  const [purpose, setPurpose] = useState('');
  const [status, setStatus] = useState('paid');
  const [refunding, setRefunding] = useState<PaymentRow | null>(null);
  const query = { q: useDebounced(q.trim()), purpose, status, limit: 25 };
  const { data, error, mutate, refetch } = useApiQuery<PaymentList>('/api/office/payments', query);
  const more = useAction(async () => {
    const next = await api.get<PaymentList>('/api/office/payments', { ...query, page: data!.pagination.page + 1 });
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
        <Select label="For" value={purpose} onChange={(event) => setPurpose(event.target.value)} options={[{ value: '', label: 'Everything' }, { value: 'event', label: 'Tickets' }, { value: 'dues', label: 'Memberships' }]} />
        <Select label="Show" value={status} onChange={(event) => setStatus(event.target.value)} options={[{ value: 'paid', label: 'Paid' }, { value: 'refunded', label: 'Refunded' }, { value: 'waiting', label: 'Not finished' }]} />
      </div>
      {error && <Banner variant="danger">{error}</Banner>}
      {!data && !error && <div className="skeleton" style={{ height: 200 }} />}
      {data?.payments.length === 0 && <EmptyState art={<ReceiptText size={28} />} title="No payments here" body="What people pay for tickets and memberships shows up here, with receipts." />}
      {data && data.payments.length > 0 && (
        <div className={styles.tableWrap}>
          <table className={`${styles.table} ${styles.cards}`}>
            <thead><tr><th scope="col">Who</th><th scope="col">For</th><th scope="col">Amount</th><th scope="col">When</th><th scope="col">Papers</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {data.payments.map((payment) => (
                <tr key={payment.id}>
                  <td><strong>{payment.name}</strong><br /><span className={styles.hint}>{payment.email}</span></td>
                  <td>{payment.description} <Chip outline>{PURPOSE[payment.purpose]}</Chip></td>
                  <td>
                    {inRupees(payment.amount)} {!payment.live && <Chip tone="amber">Test</Chip>}
                    {payment.refunds.map((refund) => <span key={refund.id} className={styles.hint} style={{ display: 'block' }} title={refund.reason}>{REFUND_STATE[refund.status]}: {inRupees(refund.amount)}{refund.status === 'failed' && refund.error ? `. ${refund.error}` : ''}</span>)}
                  </td>
                  <td>{formatDate(payment.at)}{payment.method && <span className={styles.hint} style={{ display: 'block' }}>{payment.method}</span>}</td>
                  <td>{payment.invoices.map((invoice) => <Link key={invoice.id} href={`/invoices/${invoice.id}`} className={styles.postLink} style={{ display: 'block' }} title={INVOICE_TITLE[invoice.kind]}>{invoice.number}</Link>)}</td>
                  <td><div className={styles.rowActions}>{payment.refundable > 0 && <Button size="sm" variant="ghost" aria-label={`Refund ${payment.name}`} onClick={() => setRefunding(payment)}>Refund</Button>}</div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data?.pagination.hasMore && <Button variant="secondary" loading={more.pending} onClick={() => more.run()}>Show more</Button>}
      {refunding && <Refund payment={refunding} onClose={() => setRefunding(null)} onDone={() => { setRefunding(null); refetch(); }} />}
    </>
  );
}
