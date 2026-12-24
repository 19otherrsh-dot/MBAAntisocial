import type { readProforma } from '@campus/core/billing/buy';
import { inRupees } from '@campus/core/payments/paise';
import { formatDate } from '@campus/core/utils';
import PrintButton from './PrintButton';
import styles from './invoice.module.css';

/** What a college pays from, before it has paid. */
export default function ProformaSheet({ bill: { payment, seller, bank, payWithinDays } }: { bill: Awaited<ReturnType<typeof readProforma>> }) {
  const to = payment.billTo!;
  const rate = payment.lines[0].gstRate;
  const before = Math.round((payment.amount * 100) / (100 + rate));
  return (
    <main className={styles.sheet}>
      <header className={styles.top}>
        <div>
          <h1>Proforma invoice</h1>
          <p>{formatDate(payment.createdAt)}</p>
          <p>Please pay within {payWithinDays} days.</p>
        </div>
        <PrintButton />
      </header>
      <div className={styles.parties}>
        <section><h2>From</h2><p><strong>{seller.legalName}</strong></p><p className={styles.address}>{seller.address}</p>{seller.gstin && <p>GSTIN {seller.gstin}</p>}</section>
        <section><h2>To</h2><p><strong>{to.name}</strong></p><p className={styles.address}>{to.address}</p>{to.gstin && <p>GSTIN {to.gstin}</p>}</section>
      </div>
      <dl className={styles.facts}>
        <dt>For</dt><dd>{payment.description}</dd>
        <dt>Pay to</dt><dd>{bank.name}</dd>
        <dt>Account</dt><dd>{bank.account}</dd>
        <dt>IFSC</dt><dd>{bank.ifsc}{bank.bank && `, ${bank.bank}`}</dd>
      </dl>
      <dl className={styles.totals}>
        {rate > 0 && <><dt>Before tax</dt><dd>{inRupees(before)}</dd><dt>GST at {rate}%</dt><dd>{inRupees(payment.amount - before)}</dd></>}
        <dt><strong>To pay</strong></dt><dd><strong>{inRupees(payment.amount)}</strong></dd>
      </dl>
      <p className={styles.foot}>Not a tax invoice. That follows when the transfer arrives, or before it if your accounts office needs one to pay: ask us.</p>
    </main>
  );
}
