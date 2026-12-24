import { ProviderError, type Mandate, type PaymentProvider, type RecurringProvider, type SentRefund, type TakenPayment } from '../payments/provider';

/** A payment provider in memory, which can be told to misbehave in the ways real ones do. */
export class FakeProvider implements PaymentProvider, RecurringProvider {
  readonly orders = new Map<string, { amount: number; receipt: string }>();
  readonly payments: TakenPayment[] = [];
  readonly mandates = new Map<string, { amount: number; status: Mandate['status']; every: string; times: number }>();
  /** Whether this account may collect by itself. */
  recurring = true;
  readonly refunds = new Map<string, SentRefund & { payment: string; amount: number }>();
  /** While true, nothing answers. */
  away = false;
  /** What becomes of the next refunds. */
  outcome: SentRefund['status'] | 'refused' = 'processed';
  private n = 0;

  private answer() {
    if (this.away) throw new ProviderError('No answer.', true);
  }
  async check() {
    this.answer();
  }
  async createOrder({ amount, receipt }: { amount: number; receipt: string }) {
    this.answer();
    const id = `order_${(this.n += 1)}`;
    this.orders.set(id, { amount, receipt });
    return { id };
  }
  /** Someone pays. */
  pay(orderId: string, { captured = true, at = new Date(), amount = this.orders.get(orderId)?.amount ?? 0 } = {}): string {
    const id = `pay_${(this.n += 1)}`;
    this.payments.push({ id, orderId, amount, captured, method: 'upi', fee: Math.round(amount * 0.02), at });
    return id;
  }
  async paymentsOf(orderId: string) {
    this.answer();
    return this.payments.filter((payment) => payment.orderId === orderId);
  }
  async canRecur() {
    this.answer();
    return this.recurring;
  }
  async startMandate({ amount, every, times }: { amount: number; every: string; times: number }) {
    this.answer();
    if (!this.recurring) throw new ProviderError('Subscriptions are not enabled.', false, 400);
    const id = `sub_${(this.n += 1)}`;
    this.mandates.set(id, { amount, every, times, status: 'waiting' });
    return { id };
  }
  /** Someone's bank pays the next one. The first time, that is them agreeing to it. */
  charge(mandate: string, at = new Date()): string {
    const known = this.mandates.get(mandate)!;
    known.status = 'running';
    const order = `order_${(this.n += 1)}`;
    this.orders.set(order, { amount: known.amount, receipt: mandate });
    this.chargesOf.set(order, mandate);
    return this.pay(order, { at });
  }
  private readonly chargesOf = new Map<string, string>();
  async mandate(id: string, known: ReadonlySet<string>) {
    this.answer();
    return { status: this.mandates.get(id)!.status, charges: this.payments.filter((payment) => this.chargesOf.get(payment.orderId) === id && !known.has(payment.id)) };
  }
  async stopMandate(id: string) {
    this.answer();
    const mandate = this.mandates.get(id)!;
    if (mandate.status === 'ended') throw new ProviderError('Subscription is not cancellable in cancelled status.', false, 400);
    mandate.status = 'ended';
  }
  async refund(payment: string, { amount, key }: { amount: number; key: string }) {
    this.answer();
    if (this.outcome === 'refused') throw new ProviderError('Not enough balance.', false, 400);
    const known = this.refunds.get(key);
    if (known) return known;
    const refund = { id: `rfnd_${(this.n += 1)}`, status: this.outcome, payment, amount };
    this.refunds.set(key, refund);
    return refund;
  }
  async refundStatus(id: string) {
    this.answer();
    return [...this.refunds.values()].find((refund) => refund.id === id)!;
  }
  async taken(from: Date, to: Date, skip: number) {
    this.answer();
    const all = this.payments.filter(({ at }) => at >= from && at <= to);
    return { payments: all.slice(skip, skip + 2), more: all.length > skip + 2 };
  }
  get sentBack() {
    return [...this.refunds.values()].reduce((sum, refund) => sum + refund.amount, 0);
  }
}
