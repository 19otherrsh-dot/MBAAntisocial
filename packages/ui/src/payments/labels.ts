import type { InvoiceKind, PaymentPurpose, RefundStatus } from '@campus/core/models/Payment';

/** What things are called, wherever money is shown. A new purpose is a new entry in each. */
const TITLE: Record<InvoiceKind, string> = { invoice: 'Tax invoice', receipt: 'Receipt', donation: 'Donation receipt', credit_note: 'Credit note' };
/** A gift that goes back was never a sale, so there is nothing to credit. */
export const invoiceTitle = (kind: InvoiceKind, gift = false): string => (kind === 'credit_note' && gift ? 'Donation receipt cancelled' : TITLE[kind]);

export const REFUND_STATE: Record<RefundStatus, string> = { asked: 'Refund being sent', sent: 'Refund with the bank', done: 'Refunded', failed: 'Refund did not go through' };
export const PURPOSE: Record<PaymentPurpose, string> = { event: 'Tickets', dues: 'Memberships', gift: 'Gifts', plan: 'Plans' };
export const TAKES_BACK: Record<PaymentPurpose, string> = { event: 'Cancel their booking too', dues: 'End this membership too', gift: 'Their gift is taken off the appeal', plan: 'End this year of their plan too' };
export const WAY: Record<string, string> = { bank: 'Bank transfer', cheque: 'Cheque', cash: 'Cash', other: 'Another way' };
