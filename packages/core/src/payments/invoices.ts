import type { Types } from 'mongoose';
import { ApiError } from '../api/errors';
import { Invoice, Payment, type IInvoice, type InvoiceKind, type IPayment, type IRefund, type PaymentLine } from '../models/Payment';
import { billingOf } from './account';
import { financialYear, shareOut, taxLine } from './gst';
import { PAPERS } from './papers';

/**
 * Invoices, receipts and credit notes. Tax rules want numbers that run without
 * gaps, so a number is taken by writing the document that uses it: the next
 * one after the last, and again if someone else got there first.
 */
const LETTER: Record<InvoiceKind, string> = { invoice: 'I', receipt: 'R', donation: 'D', credit_note: 'C' };
const TRIES = 50;
const isDuplicate = (error: unknown) => (error as { code?: number }).code === 11000;

/** Starts the key of a refund for something that could not be handed over. */
export const UNDELIVERED = 'undelivered:';

type Draft = Omit<IInvoice, '_id' | 'series' | 'n' | 'number' | 'issuedAt'>;

async function issue(draft: Draft, prefix: string, now: Date): Promise<IInvoice> {
  const series = `${prefix}${LETTER[draft.kind]}/${financialYear(now)}`;
  const { campus, payment, refund } = draft;
  const mine = () => Invoice.findOne({ payment, refund: refund ?? null }).lean<IInvoice>();
  for (let attempt = 0; attempt < TRIES; attempt += 1) {
    const existing = await mine();
    if (existing) return existing;
    const last = await Invoice.findOne({ campus, series }).sort({ n: -1 }).select('n').lean();
    const n = (last?.n ?? 0) + 1;
    try {
      return (await Invoice.create({ ...draft, series, n, number: `${series}/${String(n).padStart(5, '0')}`, issuedAt: now })).toObject();
    } catch (error) {
      if (!isDuplicate(error)) throw error;
      // Lots of people paying at once all want the same number. A short, uneven wait lets them take turns.
      await new Promise((resolve) => setTimeout(resolve, Math.random() * 20 * (attempt + 1)));
    }
  }
  throw new Error('No invoice number could be taken.');
}

export async function issueInvoice(payment: IPayment, now = new Date()): Promise<IInvoice> {
  const billing = await billingOf(payment.campus);
  const registered = Boolean(billing.gstin);
  const place = payment.place || billing.state;
  const { billTo } = payment;
  return issue(
    {
      campus: payment.campus, payment: payment._id,
      // Tax can only be charged by someone registered for it, on something that carries it.
      kind: registered && payment.lines.some((line) => line.gstRate > 0) ? 'invoice' : 'receipt',
      seller: { name: billing.legalName, address: billing.address, gstin: billing.gstin, state: billing.state },
      buyer: billTo ? { name: billTo.name, email: payment.payerEmail, address: billTo.address, gstin: billTo.gstin } : { name: payment.payerName, email: payment.payerEmail }, place,
      lines: payment.lines.filter((line) => line.price > 0).map((line) => taxLine(line, { registered, sameState: place === billing.state, sac: billing.sac[payment.purpose as keyof typeof billing.sac] ?? '' })),
      total: payment.amount, test: !payment.live,
      ...(await PAPERS[payment.purpose]?.(payment)),
    },
    billing.prefix, now
  );
}

/** Takes back some or all of an invoice. Null when the money went straight back, and so there was never anything to invoice. */
export async function issueCreditNote(refund: IRefund, now = new Date()): Promise<IInvoice | null> {
  if (refund.extra || refund.key.startsWith(UNDELIVERED)) return null;
  // Someone quick can cancel before their invoice has been written, and it has to come first.
  const original = await issueInvoice((await Payment.findById(refund.payment).lean<IPayment>())!, now);
  const { campus, payment, seller, buyer, place, donation, test } = original;
  const lines: PaymentLine[] = original.lines.map(({ label, quantity, price, gstRate }) => ({ label, quantity, price, gstRate }));
  const sac = new Map(original.lines.map((line) => [line.label, line.sac]));
  return issue(
    {
      campus, payment, refund: refund._id, kind: 'credit_note', seller, buyer, place, donation, test, total: refund.amount,
      lines: shareOut(lines, refund.amount).map((line) => taxLine(line, { registered: Boolean(seller.gstin), sameState: place === seller.state, sac: sac.get(line.label) })),
      against: { number: original.number, issuedAt: original.issuedAt },
    },
    original.series.split('/')[0].slice(0, -1), now
  );
}

const present = (doc: IInvoice) => {
  const { _id, payment, refund, campus: _campus, ...shown } = doc;
  void _campus;
  return { ...shown, id: String(_id), payment: String(payment), refund: refund ? String(refund) : null };
};
export type InvoiceView = ReturnType<typeof present>;

/** One invoice, for the person who paid it or for the office of the college they paid. Whoever calls says which they have checked. */
export type InvoiceReader = { payer: string } | { office: string } | { billedTo: string };
export async function readInvoice(reader: InvoiceReader, id: string): Promise<InvoiceView> {
  const doc = await Invoice.findById(id).lean<IInvoice>();
  const allowed = doc && ('office' in reader ? doc.campus === reader.office : await Payment.exists({ _id: doc.payment, ...('billedTo' in reader ? { 'billTo.campus': reader.billedTo } : { payer: reader.payer }) }));
  if (!allowed) throw ApiError.notFound('There is no such invoice.');
  return present(doc);
}

export const invoicesFor = (payments: Types.ObjectId[]) => Invoice.find({ payment: { $in: payments } }).sort({ issuedAt: 1 }).select('payment refund number kind').lean<Pick<IInvoice, '_id' | 'payment' | 'refund' | 'number' | 'kind'>[]>();
