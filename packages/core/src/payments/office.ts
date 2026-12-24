import { z } from 'zod';
import { containing } from '../alumni/criteria';
import { ApiError } from '../api/errors';
import { pageMeta, paginate, paginationSchema, type Actor } from '../api/handler';
import { recordAudit } from '../audit';
import { FUNDS, Invoice, Payment, PAYMENT_PURPOSES, type IInvoice, type IPayment } from '../models/Payment';
import { formatDate } from '../utils';
import { providerFor } from './account';
import { DELIVERIES } from './deliveries';
import { invoicesFor } from './invoices';
import { ProviderError, type TakenPayment } from './provider';
import { askRefund, refundsOf } from './refunds';
import { settle } from './settle';

/** The office's view of the money: what came in, sending it back, and checking it against the provider's own figures. */
export const paymentsQuery = paginationSchema.extend({ q: z.string().trim().max(80).optional(), purpose: z.enum(PAYMENT_PURPOSES).optional(), status: z.enum(['paid', 'refunded', 'waiting']).optional() });

const STATUS_WHERE = {
  paid: { status: 'paid' as const },
  refunded: { status: 'paid' as const, refunded: { $gt: 0 } },
  waiting: { status: 'waiting' as const },
};

async function present(payments: IPayment[]) {
  const ids = payments.map((payment) => payment._id);
  const [refunds, invoices] = await Promise.all([refundsOf(ids), invoicesFor(ids)]);
  const of = <T extends { payment: unknown }>(all: T[], id: unknown) => all.filter((entry) => String(entry.payment) === String(id));
  return payments.map((payment) => ({
    id: String(payment._id), purpose: payment.purpose, description: payment.description, name: payment.payerName, email: payment.payerEmail, amount: payment.amount, status: payment.status,
    at: payment.paidAt ?? payment.createdAt, method: payment.method, reference: payment.providerPaymentId ?? payment.offline?.reference ?? '', byHand: Boolean(payment.offline), wholeOnly: Boolean(DELIVERIES[payment.purpose].wholeOnly), fund: payment.fund, billedTo: payment.billTo?.name ?? '', refundable: payment.status === 'paid' ? payment.refundable : 0, live: payment.live,
    refunds: of(refunds, payment._id).map((refund) => ({ id: String(refund._id), amount: refund.amount, status: refund.status, reason: refund.reason, error: refund.error, by: refund.byName, at: refund.createdAt })),
    invoices: of(invoices, payment._id).map((invoice) => ({ id: String(invoice._id), number: invoice.number, kind: invoice.kind })),
  }));
}
export type PaymentRow = Awaited<ReturnType<typeof present>>[number];

export async function listPayments(campus: string, { q, purpose, status, page, limit }: z.infer<typeof paymentsQuery>) {
  const where = {
    campus, ...(purpose ? { purpose } : {}),
    // Ones nobody finished are noise unless asked for.
    ...(status ? STATUS_WHERE[status] : { status: 'paid' as const }),
    ...(q ? { $or: [{ payerName: containing(q) }, { payerEmail: containing(q) }, { description: containing(q) }, { providerPaymentId: q }] } : {}),
  };
  const [payments, total, sums] = await Promise.all([
    Payment.find(where).sort({ createdAt: -1 }).skip(paginate({ page, limit }).skip).limit(limit).lean<IPayment[]>(), Payment.countDocuments(where),
    Payment.aggregate<{ taken: number; refunded: number }>([{ $match: { campus, status: 'paid' } }, { $group: { _id: null, taken: { $sum: '$amount' }, refunded: { $sum: '$refunded' } } }]),
  ]);
  return { payments: await present(payments), totals: { taken: sums[0]?.taken ?? 0, refunded: sums[0]?.refunded ?? 0 }, pagination: pageMeta({ page, limit }, total) };
}
export type PaymentList = Awaited<ReturnType<typeof listPayments>>;

export const myPayments = async (user: string, campus: string) => present(await Payment.find({ payer: user, campus, status: 'paid' }).sort({ createdAt: -1 }).limit(200).lean<IPayment[]>());

export const refundSchema = z.object({
  amount: z.number().int().min(100, 'At least one rupee.'),
  reason: z.string().trim().min(3, 'Say why, for the credit note and the log.').max(200),
  /** Also take back what was paid for. */
  takeBack: z.boolean().default(false),
  /** Made by the form when it opens, so pressing the button twice is one refund. */
  once: z.string().regex(/^[\w-]{8,60}$/),
});

export async function refundPayment(by: Actor, id: string, { amount, reason, takeBack, once }: z.infer<typeof refundSchema>): Promise<void> {
  const payment = await Payment.findOne({ _id: id, campus: by.campus, status: 'paid' }).lean<IPayment>();
  if (!payment) throw ApiError.notFound('There is no such payment.');
  if (!payment.settledAt) throw ApiError.conflict('This payment is still being worked through. Try again in a minute.');
  const { takeBack: undo, wholeOnly } = DELIVERIES[payment.purpose];
  if (wholeOnly && amount !== payment.amount) throw ApiError.unprocessable('Some fields need fixing.', { amount: 'This one goes back whole, because its receipt is cancelled with it.' });
  const asked = await askRefund({ payment, amount, reason, key: `office:${id}:${once}`, by });
  if (asked) await recordAudit({ actor: by, action: 'payment.refunded', target: { type: 'payment', id, label: `${payment.payerName}: ${payment.description}`.slice(0, 200) }, detail: { amount, reason, takeBack } });
  // Repeated along with a repeated press, in case the first one got no further than the money.
  if (takeBack || wholeOnly) await undo(payment);
}

/* ───────────────── Checking against the provider ───────────────── */

export const periodSchema = z
  .object({ from: z.coerce.date(), to: z.coerce.date(), fund: z.enum(FUNDS).default('main') })
  .refine(({ from, to }) => to > from, { path: ['to'], message: 'The end has to be after the start.' })
  .refine(({ from, to }) => to.getTime() - from.getTime() <= 93 * 86_400_000, { path: ['to'], message: 'Three months at most.' });
export type Period = z.infer<typeof periodSchema>;

const MOST = 5_000;

async function everythingTaken(campus: string, { from, to, fund }: Period): Promise<TakenPayment[]> {
  const { provider } = await providerFor(campus, fund);
  const all: TakenPayment[] = [];
  for (;;) {
    const { payments, more } = await provider.taken(from, to, all.length);
    all.push(...payments);
    if (!more) return all.filter((payment) => payment.captured);
    if (all.length >= MOST) throw ApiError.unprocessable(`There are over ${MOST} payments in that time. Choose a shorter one.`);
  }
}

/** Compares the provider's list with ours, and puts right whatever we had not heard about. */
export async function reconcile(by: Actor, period: Period) {
  const taken = await everythingTaken(by.campus, period).catch((error) => {
    if (error instanceof ProviderError) throw new ApiError(503, 'provider_away', 'Razorpay is not answering. Try again in a minute.');
    throw error;
  });
  const orders = await Payment.find({ campus: by.campus, orderId: { $in: taken.map((payment) => payment.orderId).filter(Boolean) } }).lean<IPayment[]>();
  const ours = new Map(orders.map((payment) => [payment.orderId!, payment]));
  const late = orders.filter((payment) => payment.status !== 'paid' || !payment.settledAt);
  for (const payment of late) await settle(payment);

  const seen = new Set(taken.map((payment) => payment.id));
  const elsewhere = taken.filter((payment) => !ours.has(payment.orderId));
  // Right at the edges of the period the two clocks can disagree, so a payment there is looked up rather than reported.
  const missing = (await Payment.find({ campus: by.campus, fund: period.fund, offline: { $exists: false }, status: 'paid', paidAt: { $gte: period.from, $lt: period.to } }).lean<IPayment[]>()).filter((payment) => !seen.has(payment.providerPaymentId!));
  const sum = (payments: readonly { amount: number }[]) => payments.reduce((total, payment) => total + payment.amount, 0);
  const matched = taken.filter((payment) => ours.has(payment.orderId));
  return {
    matched: { count: matched.length, amount: sum(matched), fees: matched.reduce((total, payment) => total + payment.fee, 0) },
    fixed: await present(late), elsewhere: { count: elsewhere.length, amount: sum(elsewhere) }, missing: await present(missing),
  };
}
export type Reconciliation = Awaited<ReturnType<typeof reconcile>>;

/** Every invoice, receipt and credit note, with the tax split out, for the college's accountant. */
export async function accountRows(campus: string, { from, to }: Pick<Period, 'from' | 'to'>): Promise<unknown[][]> {
  const documents = await Invoice.find({ campus, issuedAt: { $gte: from, $lt: to } }).sort({ issuedAt: 1, n: 1 }).lean<IInvoice[]>();
  const payments = new Map((await Payment.find({ _id: { $in: documents.map((doc) => doc.payment) } }).select('providerPaymentId method description live').lean()).map((payment) => [String(payment._id), payment]));
  const rupees = (paise: number) => (paise / 100).toFixed(2);
  return [
    ['Date', 'Number', 'Type', 'Against', 'Name', 'Email', 'For', 'Place of supply', 'SAC', 'Taxable (₹)', 'CGST (₹)', 'SGST (₹)', 'IGST (₹)', 'Total (₹)', 'Razorpay payment', 'Method', 'Test'],
    ...documents.map((doc) => {
      const payment = payments.get(String(doc.payment));
      const sign = doc.kind === 'credit_note' ? -1 : 1;
      const total = (key: 'taxable' | 'cgst' | 'sgst' | 'igst') => rupees(sign * doc.lines.reduce((sum, line) => sum + line[key], 0));
      return [
        formatDate(doc.issuedAt), doc.number, doc.kind.replace('_', ' '), doc.against?.number ?? '', doc.buyer.name, doc.buyer.email, payment?.description ?? '', doc.place, [...new Set(doc.lines.map((line) => line.sac).filter(Boolean))].join(' '),
        total('taxable'), total('cgst'), total('sgst'), total('igst'), rupees(sign * doc.total), payment?.providerPaymentId ?? '', payment?.method ?? '', payment?.live ? '' : 'Yes',
      ];
    }),
  ];
}
