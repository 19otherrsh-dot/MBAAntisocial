import { createHmac, timingSafeEqual } from 'node:crypto';
import { ProviderError, type Mandate, type PaymentProvider, type RecurringProvider, type Rhythm, type SentRefund, type TakenPayment } from './provider';

/** Razorpay's API, as much of it as is needed. Field names follow its official Node SDK, version 2.9.9. */
interface RazorpayPayment {
  id: string;
  order_id: string | null;
  amount: number;
  currency: string;
  status: 'created' | 'authorized' | 'captured' | 'refunded' | 'failed';
  method?: string;
  fee?: number | null;
  created_at: number;
}
interface RazorpayRefund {
  id: string;
  status: SentRefund['status'];
}
interface RazorpaySubscription {
  id: string;
  status: 'created' | 'authenticated' | 'active' | 'pending' | 'halted' | 'cancelled' | 'completed' | 'expired';
}
interface RazorpayInvoice {
  payment_id: string | null;
  status: string;
}
interface List<T> {
  count: number;
  items: T[];
}

export const RAZORPAY_API = 'https://api.razorpay.com';
const PAGE = 100;
/** Card and UPI payments that take longer than this are sent back rather than kept for a ticket that has gone. */
const LATE_MINUTES = 12;

const read = (payment: RazorpayPayment): TakenPayment => ({
  id: payment.id, orderId: payment.order_id ?? '', amount: payment.currency === 'INR' ? payment.amount : 0,
  // A refunded payment was captured first.
  captured: payment.status === 'captured' || payment.status === 'refunded',
  method: payment.method ?? '', fee: payment.fee ?? 0, at: new Date(payment.created_at * 1000),
});

const PERIOD: Record<Rhythm, { period: 'monthly' | 'yearly'; interval: number }> = { month: { period: 'monthly', interval: 1 }, quarter: { period: 'monthly', interval: 3 }, year: { period: 'yearly', interval: 1 } };
const STANDING: Record<RazorpaySubscription['status'], Mandate['status']> = {
  created: 'waiting', authenticated: 'running', active: 'running', pending: 'running', halted: 'paused', cancelled: 'ended', completed: 'ended', expired: 'ended',
};
/** How long someone has to say yes to their bank. */
const AGREE_BY_SECONDS = 86_400;

export class Razorpay implements PaymentProvider, RecurringProvider {
  constructor(
    private readonly keys: { id: string; secret: string },
    private readonly api = RAZORPAY_API,
    private readonly fetcher: typeof fetch = fetch
  ) {}

  private async call<T>(method: 'GET' | 'POST', path: string, body?: unknown, headers: Record<string, string> = {}): Promise<T> {
    let response: Response;
    try {
      response = await this.fetcher(`${this.api}/v1${path}`, {
        method,
        headers: { Authorization: `Basic ${Buffer.from(`${this.keys.id}:${this.keys.secret}`).toString('base64')}`, ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(10_000),
        cache: 'no-store',
      });
    } catch (error) {
      throw new ProviderError(`Razorpay could not be reached: ${(error as Error).message}`, true);
    }
    const answer = (await response.json().catch(() => null)) as (T & { error?: { description?: string } }) | null;
    if (response.ok && answer) return answer;
    const temporary = response.status >= 500 || response.status === 429 || response.status === 409 || response.ok;
    throw new ProviderError(answer?.error?.description ?? `Razorpay answered ${response.status}.`, temporary, response.status);
  }

  async check() {
    await this.call('GET', '/orders?count=1');
  }

  async createOrder({ amount, receipt, notes }: { amount: number; receipt: string; notes: Record<string, string> }) {
    return this.call<{ id: string }>('POST', '/orders', {
      amount, currency: 'INR', receipt, notes,
      payment: { capture: 'automatic', capture_options: { automatic_expiry_period: LATE_MINUTES, manual_expiry_period: 7200, refund_speed: 'normal' } },
    });
  }

  async paymentsOf(orderId: string) {
    return (await this.call<List<RazorpayPayment>>('GET', `/orders/${encodeURIComponent(orderId)}/payments`)).items.map(read);
  }

  async refund(paymentId: string, { amount, key }: { amount: number; key: string }) {
    const { id, status } = await this.call<RazorpayRefund>('POST', `/payments/${encodeURIComponent(paymentId)}/refund`, { amount, speed: 'normal' }, { 'X-Refund-Idempotency': key });
    return { id, status };
  }

  async refundStatus(refundId: string) {
    const { id, status } = await this.call<RazorpayRefund>('GET', `/refunds/${encodeURIComponent(refundId)}`);
    return { id, status };
  }

  /** Subscriptions have to be switched on for an account, by asking Razorpay. Where they are not, this is refused. */
  async canRecur() {
    try {
      await this.call('GET', '/plans?count=1');
      return true;
    } catch (error) {
      if (error instanceof ProviderError && !error.temporary) return false;
      throw error;
    }
  }

  async startMandate({ amount, every, times, label, notes }: { amount: number; every: Rhythm; times: number; label: string; notes: Record<string, string> }) {
    const plan = await this.call<{ id: string }>('POST', '/plans', { ...PERIOD[every], item: { name: label.slice(0, 80), amount, currency: 'INR' }, notes });
    const { id } = await this.call<RazorpaySubscription>('POST', '/subscriptions', { plan_id: plan.id, total_count: times, customer_notify: 1, expire_by: Math.floor(Date.now() / 1000) + AGREE_BY_SECONDS, notes });
    return { id };
  }

  async mandate(id: string, known: ReadonlySet<string>) {
    const { status } = await this.call<RazorpaySubscription>('GET', `/subscriptions/${encodeURIComponent(id)}`);
    const { items } = await this.call<List<RazorpayInvoice>>('GET', `/invoices?subscription_id=${encodeURIComponent(id)}&count=${PAGE}`);
    const fresh = items.filter((invoice) => invoice.status === 'paid' && invoice.payment_id && !known.has(invoice.payment_id));
    // Its own record of each payment, rather than the invoice's word for it.
    const charges: TakenPayment[] = [];
    for (const { payment_id } of fresh) charges.push(read(await this.call<RazorpayPayment>('GET', `/payments/${encodeURIComponent(payment_id!)}`)));
    return { status: STANDING[status], charges };
  }

  async stopMandate(id: string) {
    await this.call('POST', `/subscriptions/${encodeURIComponent(id)}/cancel`, { cancel_at_cycle_end: 0 });
  }

  async taken(from: Date, to: Date, skip: number) {
    const seconds = (date: Date) => Math.floor(date.getTime() / 1000);
    const { items } = await this.call<List<RazorpayPayment>>('GET', `/payments?from=${seconds(from)}&to=${seconds(to)}&count=${PAGE}&skip=${skip}`);
    return { payments: items.map(read), more: items.length === PAGE };
  }
}

/** The report is really from Razorpay: signed, over the exact bytes sent, with the secret we gave this college. */
export function signedByRazorpay(raw: string, signature: string, secret: string): boolean {
  if (!secret) return false;
  const expected = Buffer.from(createHmac('sha256', secret).update(raw).digest('hex'));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/** What a report is about. What it says happened is not taken from it: we look that up. */
export function readReport(raw: string): { orderId?: string; refundId?: string; mandateId?: string } {
  const { payload } = JSON.parse(raw) as { payload?: Record<string, { entity?: Record<string, unknown> }> };
  const id = (value: unknown) => (typeof value === 'string' && /^[A-Za-z0-9_]{1,60}$/.test(value) ? value : undefined);
  return { orderId: id(payload?.payment?.entity?.order_id) ?? id(payload?.order?.entity?.id), refundId: id(payload?.refund?.entity?.id), mandateId: id(payload?.subscription?.entity?.id) };
}
