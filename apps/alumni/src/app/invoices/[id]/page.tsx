import type { Metadata } from 'next';
import { INVOICE_TITLE } from '@/components/invoice-title';
import PrintButton from '@/components/PrintButton';
import { orNotFound, pageMember } from '@/lib/page-member';
import { GST_STATES } from '@campus/core/payments/gst';
import { readInvoice } from '@campus/core/payments/invoices';
import { inRupees } from '@campus/core/payments/paise';
import { hasStepUp } from '@campus/core/security/two-factor';
import { formatDate } from '@campus/core/utils';
import styles from './invoice.module.css';

export const metadata: Metadata = { title: 'Receipt' };

/** An invoice, receipt or credit note, exactly as issued. A page rather than a file: any phone can open it, and any browser can save it as a PDF. */
export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { actor } = await pageMember();
  const asOffice = actor.isAlumniOffice && (await hasStepUp(actor.id, actor.sid));
  const invoice = await orNotFound(readInvoice({ payer: actor.id }, id).catch((error) => (asOffice ? readInvoice({ office: actor.campus }, id) : Promise.reject(error))));
  const { seller, buyer, lines } = invoice;
  const taxed = lines.some((line) => line.gstRate > 0);
  const sum = (key: 'taxable' | 'cgst' | 'sgst' | 'igst') => lines.reduce((total, line) => total + line[key], 0);
  return (
    <main className={styles.sheet}>
      <header className={styles.top}>
        <div>
          <h1>{INVOICE_TITLE[invoice.kind]}</h1>
          <p>{invoice.number}</p>
          <p>{formatDate(invoice.issuedAt)}</p>
          {invoice.against && <p>Against {invoice.against.number} of {formatDate(invoice.against.issuedAt)}</p>}
        </div>
        <PrintButton />
      </header>
      <div className={styles.parties}>
        <section>
          <h2>From</h2>
          <p><strong>{seller.name}</strong></p>
          <p className={styles.address}>{seller.address}</p>
          {seller.gstin && <p>GSTIN {seller.gstin}</p>}
        </section>
        <section>
          <h2>To</h2>
          <p><strong>{buyer.name}</strong></p>
          <p>{buyer.email}</p>
          {taxed && <p>Place of supply: {GST_STATES[invoice.place]} ({invoice.place})</p>}
        </section>
      </div>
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
      <dl className={styles.totals}>
        {taxed && <><dt>Before tax</dt><dd>{inRupees(sum('taxable'))}</dd></>}
        {sum('cgst') > 0 && <><dt>CGST</dt><dd>{inRupees(sum('cgst'))}</dd><dt>SGST</dt><dd>{inRupees(sum('sgst'))}</dd></>}
        {sum('igst') > 0 && <><dt>IGST</dt><dd>{inRupees(sum('igst'))}</dd></>}
        <dt><strong>{invoice.kind === 'credit_note' ? 'Refunded' : 'Paid'}</strong></dt><dd><strong>{inRupees(invoice.total)}</strong></dd>
      </dl>
      <p className={styles.foot}>{taxed ? 'Prices include GST. ' : ''}Made by a computer, so it needs no signature.</p>
    </main>
  );
}
