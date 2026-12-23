import { ProviderError, type PaymentProvider, type SentRefund, type TakenPayment } from '../payments/provider';

/** A payment provider in memory, which can be told to misbehave in the ways real ones do. */
export class FakeProvider implements PaymentProvider {
  readonly orders = new Map<string, { amount: number; receipt: string }>();
  readonly payments: TakenPayment[] = [];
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
