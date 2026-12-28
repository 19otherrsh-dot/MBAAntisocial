'use client';

import Link from 'next/link';
import { ReceiptText } from 'lucide-react';
import type { PaymentRow } from '@campus/core/payments/office';
import { inRupees } from '@campus/core/payments/paise';
import { formatDate } from '@campus/core/utils';
import LoadProblem from '@campus/ui/LoadProblem';
import { EmptyState } from '@campus/ui/Display';
import { useApiQuery } from '@campus/ui/client/hooks';
import { invoiceTitle, REFUND_STATE } from '@campus/ui/payments/labels';
import styles from '@/app/(app)/app.module.css';
import Head from './office/Head';

export default function MyPayments() {
  const { data, error } = useApiQuery<{ payments: PaymentRow[] }>('/api/payments');
  return (
    <>
      <Head title="Payments" body="What you have paid your college here, with receipts." />
      <LoadProblem error={error} />
      {!data && !error && <div className="skeleton" style={{ height: 160 }} />}
      {data?.payments.length === 0 && <EmptyState art={<ReceiptText size={28} />} title="Nothing yet" body="Tickets, memberships and gifts you pay for show up here." />}
      <div className={styles.narrow}>
        {data?.payments.map((payment) => (
          <section key={payment.id} className={styles.card} aria-label={payment.description}>
            <div className={styles.cardHead}>
              <div><h2 className={styles.section}>{payment.description}</h2><p className={styles.hint}>{formatDate(payment.at)}</p></div>
              <strong>{inRupees(payment.amount)}</strong>
            </div>
            {payment.refunds.map((refund) => <p key={refund.id} className={styles.hint}>{inRupees(refund.amount)} {REFUND_STATE[refund.status].toLowerCase()}: {refund.reason}</p>)}
            <div className="row gap-3 wrap">{payment.invoices.map((invoice) => <Link key={invoice.id} href={`/invoices/${invoice.id}`} className={styles.postLink}>{invoiceTitle(invoice.kind, payment.purpose === 'gift')} {invoice.number}</Link>)}</div>
          </section>
        ))}
      </div>
    </>
  );
}
