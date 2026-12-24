/** What we need from whoever takes the money. Razorpay is the one there is; another would be another class. */
export interface TakenPayment {
  id: string;
  orderId: string;
  amount: number;
  /** The money is the college's. Anything less is not yet a payment. */
  captured: boolean;
  method: string;
  fee: number;
  at: Date;
}

export interface SentRefund {
  id: string;
  status: 'pending' | 'processed' | 'failed';
}

/** A standing instruction to someone's bank, and what it has brought in. */
export interface Mandate {
  /** `waiting` until the bank agrees; `paused` when it has stopped answering for this person; `ended` for good. */
  status: 'waiting' | 'running' | 'paused' | 'ended';
  /** Payments not already known. */
  charges: TakenPayment[];
}
export const RHYTHMS = ['month', 'quarter', 'year'] as const;
export type Rhythm = (typeof RHYTHMS)[number];

/** Collecting the same amount again and again. Apart from the rest because not every account can, and most of the app never asks. */
export interface RecurringProvider {
  canRecur(): Promise<boolean>;
  startMandate(ask: { amount: number; every: Rhythm; times: number; label: string; notes: Record<string, string> }): Promise<{ id: string }>;
  mandate(id: string, known: ReadonlySet<string>): Promise<Mandate>;
  stopMandate(id: string): Promise<void>;
}

export interface PaymentProvider {
  /** Throws when the keys do not work. */
  check(): Promise<void>;
  createOrder(order: { amount: number; receipt: string; notes: Record<string, string> }): Promise<{ id: string }>;
  /** Every attempt at paying an order. */
  paymentsOf(orderId: string): Promise<TakenPayment[]>;
  /** The same `key` twice is one refund. */
  refund(paymentId: string, refund: { amount: number; key: string }): Promise<SentRefund>;
  refundStatus(refundId: string): Promise<SentRefund>;
  /** Everything taken in a period, a page at a time, for checking against our own records. */
  taken(from: Date, to: Date, skip: number): Promise<{ payments: TakenPayment[]; more: boolean }>;
}

export class ProviderError extends Error {
  constructor(
    message: string,
    /** Worth trying again, as opposed to a plain no. */
    readonly temporary: boolean,
    readonly status = 0
  ) {
    super(message);
    this.name = 'ProviderError';
  }
}
