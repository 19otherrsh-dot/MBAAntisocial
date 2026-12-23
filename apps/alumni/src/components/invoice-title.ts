import type { InvoiceKind } from '@campus/core/models/Payment';

export const INVOICE_TITLE: Record<InvoiceKind, string> = { invoice: 'Tax invoice', receipt: 'Receipt', credit_note: 'Credit note' };
