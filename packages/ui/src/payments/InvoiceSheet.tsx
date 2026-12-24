import type { InvoiceView } from '@campus/core/payments/invoices';
import { GST_STATES } from '@campus/core/payments/gst';
import { inRupees } from '@campus/core/payments/paise';
import { formatDate } from '@campus/core/utils';
import { invoiceTitle } from './labels';
import PrintButton from './PrintButton';
import styles from './invoice.module.css';

type Sheet = Omit<InvoiceView, 'payment' | 'refund' | 'series' | 'n'>;

/** An invoice, receipt or credit note, exactly as issued. A page rather than a file: any phone can open it, and any browser can save it as a PDF. */
export default function InvoiceSheet({ invoice }: { invoice: Sheet }) {
  const { seller, buyer, lines, donation } = invoice;
  const taxed = lines.some((line) => line.gstRate > 0);
  const back = invoice.kind === 'credit_note';
  const sum = (key: 'taxable' | 'cgst' | 'sgst' | 'igst') => lines.reduce((total, line) => total + line[key], 0);
  return (
    <main className={styles.sheet}>
      {invoice.test && <p className={styles.test}>Test. No money was paid, and this proves nothing.</p>}
      <header className={styles.top}>
        <div>
          <h1>{invoiceTitle(invoice.kind, Boolean(donation))}</h1>
          <p>{invoice.number}</p>
          <p>{formatDate(invoice.issuedAt)}</p>
          {invoice.against && <p>Against {invoice.against.number} of {formatDate(invoice.against.issuedAt)}</p>}
        </div>
        <PrintButton />
      </header>
      <div className={styles.parties}>
        <section>
          <h2>{donation ? 'Received by' : 'From'}</h2>
          <p><strong>{seller.name}</strong></p>
          <p className={styles.address}>{seller.address}</p>
          {donation ? <p>PAN {donation.pan}</p> : seller.gstin && <p>GSTIN {seller.gstin}</p>}
          {donation?.approval && <p>Approval for tax deductions: {donation.approval}</p>}
          {donation?.fcra && <p>FCRA registration: {donation.fcra}</p>}
        </section>
        <section>
          <h2>{donation ? 'With thanks to' : 'To'}</h2>
          <p><strong>{buyer.name}</strong></p>
          {buyer.address && <p className={styles.address}>{buyer.address}</p>}
          <p>{buyer.email}</p>
          {buyer.gstin && <p>GSTIN {buyer.gstin}</p>}
          {donation?.donorId && <p>{donation.donorId}</p>}
          {taxed && <p>Place of supply: {GST_STATES[invoice.place]} ({invoice.place})</p>}
        </section>
      </div>
      {donation ? (
        <dl className={styles.facts}>
          <dt>For</dt><dd>{donation.purpose}</dd>
          <dt>Kind of gift</dt><dd>{donation.type}</dd>
          <dt>Received on</dt><dd>{formatDate(donation.receivedAt)}</dd>
          <dt>How it came</dt><dd>{donation.mode}{donation.reference && `, ${donation.reference}`}</dd>
          {!back && <><dt>Given in return</dt><dd>Nothing</dd></>}
        </dl>
      ) : (
        <div className={styles.scroll}>
          <table>
            <thead><tr><th scope="col">For</th>{taxed && <th scope="col">SAC</th>}<th scope="col">Number</th><th scope="col">Price</th>{taxed && <th scope="col">GST</th>}<th scope="col">Amount</th></tr></thead>
            <tbody>
              {lines.map((line) => (
                <tr key={`${line.label}${line.price}`}><td>{line.label}</td>{taxed && <td>{line.sac}</td>}<td>{line.quantity}</td><td>{inRupees(line.price)}</td>{taxed && <td>{line.gstRate}%</td>}<td>{inRupees(line.total)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <dl className={styles.totals}>
        {taxed && <><dt>Before tax</dt><dd>{inRupees(sum('taxable'))}</dd></>}
        {sum('cgst') > 0 && <><dt>CGST</dt><dd>{inRupees(sum('cgst'))}</dd><dt>SGST</dt><dd>{inRupees(sum('sgst'))}</dd></>}
        {sum('igst') > 0 && <><dt>IGST</dt><dd>{inRupees(sum('igst'))}</dd></>}
        <dt><strong>{back ? 'Refunded' : donation ? 'Received' : 'Total'}</strong></dt><dd><strong>{inRupees(invoice.total)}</strong></dd>
      </dl>
      {donation && !back && <p className={styles.note}>{donation.note}</p>}
      <p className={styles.foot}>{taxed ? 'Prices include GST. ' : ''}Made by a computer, so it needs no signature.</p>
    </main>
  );
}
