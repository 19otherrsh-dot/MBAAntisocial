/** Tax, invoice arithmetic, codes, membership terms, and what the file store is asked for. */
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { it } from 'node:test';
import { financialYear, isGstin, shareOut, taxLine } from '@campus/core/payments/gst';
import { Razorpay, readReport, signedByRazorpay } from '@campus/core/payments/razorpay';
import { ProviderError } from '@campus/core/payments/provider';
import { idInCode, isCode, makeCode } from '@campus/core/security/codes';
import { nextTerm, standingOf, yearAfter } from '@campus/core/dues/terms';
import { refusal } from '@campus/core/uploads/kinds';
import { CloudinaryStore } from '@campus/core/uploads/store';
import { rupees } from '@campus/core/payments/paise';

const line = (price: number, gstRate = 18, quantity = 1) => ({ label: 'x', quantity, price, gstRate });

it('a GSTIN is only accepted when its check character is right', () => {
  assert.equal(isGstin('27AAPFU0939F1ZV'), true);
  for (const wrong of ['27AAPFU0939F1ZW', '27AAPFU9039F1ZV', '99AAPFU0939F1ZV', '27aapfu0939f1zv', '']) assert.equal(isGstin(wrong), false, wrong);
});

it('tax is taken out of the price, never added, and always adds back up', () => {
  assert.deepEqual(pick(taxLine(line(118_000), { registered: true, sameState: true })), [100_000, 9_000, 9_000, 0, 118_000]);
  assert.deepEqual(pick(taxLine(line(118_000), { registered: true, sameState: false })), [100_000, 0, 0, 18_000, 118_000]);
  assert.deepEqual(pick(taxLine(line(118_000), { registered: false, sameState: true })), [118_000, 0, 0, 0, 118_000]);
  for (let price = 100; price < 5_000; price += 37) {
    for (const rate of [0, 5, 18, 40]) {
      for (const sameState of [true, false]) {
        const { taxable, cgst, sgst, igst, total } = taxLine(line(price, rate, 3), { registered: true, sameState });
        assert.equal(taxable + cgst + sgst + igst, total);
        assert.equal(cgst, sgst);
      }
    }
  }
});
const pick = ({ taxable, cgst, sgst, igst, total }: ReturnType<typeof taxLine>) => [taxable, cgst, sgst, igst, total];

it('a part refund is shared across the lines to the paisa', () => {
  const lines = [line(100_00), line(33_33, 5, 2), line(0)];
  for (const amount of [1_00, 77_77, 166_66]) assert.equal(shareOut(lines, amount).reduce((sum, each) => sum + each.price * each.quantity, 0), amount);
});

it('the financial year turns over on 1 April in India', () => {
  assert.equal(financialYear(new Date('2027-03-31T18:29:00Z')), '2627');
  assert.equal(financialYear(new Date('2027-03-31T18:31:00Z')), '2728');
});

it('a code works for one thing, one version, and exactly as made', () => {
  const id = 'a'.repeat(24);
  const code = makeCode('ticket', id);
  assert.equal(idInCode(code), id);
  assert.equal(isCode('ticket', code), true);
  assert.equal(isCode('member-card', code), false);
  assert.equal(isCode('ticket', code, 2), false);
  assert.equal(isCode('ticket', code.replace(id, 'b'.repeat(24))), false);
  assert.equal(isCode('ticket', `${code}x`), false);
});

it('renewing early adds a year to the end, and late starts afresh', () => {
  const now = new Date('2026-05-10T00:00:00Z');
  assert.deepEqual(nextTerm('yearly', { lifetime: false, endsAt: new Date('2026-06-01T00:00:00Z') }, now).to, new Date('2027-06-01T00:00:00Z'));
  assert.deepEqual(nextTerm('yearly', { lifetime: false, endsAt: new Date('2025-06-01T00:00:00Z') }, now).to, new Date('2027-05-10T00:00:00Z'));
  assert.equal(yearAfter(new Date('2028-02-29T00:00:00Z')).toISOString().slice(0, 10), '2029-02-28');
  assert.deepEqual(standingOf([{ to: now }, {}]), { lifetime: true });
});

it('reports count only when signed with the college’s own secret, over the exact bytes', () => {
  const raw = '{"event":"payment.captured","payload":{"payment":{"entity":{"order_id":"order_9"}}}}';
  const signature = createHmac('sha256', 's3cret').update(raw).digest('hex');
  assert.equal(signedByRazorpay(raw, signature, 's3cret'), true);
  assert.equal(signedByRazorpay(`${raw} `, signature, 's3cret'), false);
  assert.equal(signedByRazorpay(raw, signature, 'other'), false);
  assert.equal(signedByRazorpay(raw, createHmac('sha256', '').update(raw).digest('hex'), ''), false);
  assert.deepEqual(readReport(raw), { orderId: 'order_9', refundId: undefined, mandateId: undefined });
  assert.equal(readReport('{"payload":{"subscription":{"entity":{"id":"sub_1"}},"payment":{"entity":{"id":"pay_1"}}}}').mandateId, 'sub_1');
  assert.deepEqual(readReport('{"payload":{"payment":{"entity":{"order_id":{"$gt":""}}}}}').orderId, undefined);
});

it('Razorpay is asked the right things, and its answers are told apart', async () => {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  let reply: () => Response = () => Response.json({ id: 'rfnd_1', status: 'processed' });
  const razorpay = new Razorpay({ id: 'rzp_test_1', secret: 'shh' }, 'https://api.razorpay.com', async (url, init) => { calls.push({ url: String(url), init: init! }); return reply(); });
  await razorpay.refund('pay_1', { amount: 500, key: 'refund-abc' });
  assert.equal(calls[0].url, 'https://api.razorpay.com/v1/payments/pay_1/refund');
  const headers = calls[0].init.headers as Record<string, string>;
  assert.equal(headers['X-Refund-Idempotency'], 'refund-abc');
  assert.equal(headers.Authorization, `Basic ${Buffer.from('rzp_test_1:shh').toString('base64')}`);
  const temporary = async (response: () => Response) => { reply = response; return razorpay.check().then(() => null, (error: ProviderError) => error.temporary); };
  assert.equal(await temporary(() => Response.json({ error: { description: 'No.' } }, { status: 400 })), false);
  assert.equal(await temporary(() => new Response('<html>', { status: 502 })), true);
  assert.equal(await temporary(() => new Response('<html>', { status: 200 })), true);
  reply = () => Response.json({ items: [{ id: 'p', order_id: 'o', amount: 100, currency: 'USD', status: 'captured', created_at: 1 }, { id: 'q', order_id: 'o', amount: 100, currency: 'INR', status: 'authorized', created_at: 1 }] });
  assert.deepEqual((await razorpay.paymentsOf('o')).map(({ amount, captured }) => [amount, captured]), [[0, true], [100, false]]);
});

it('a regular gift is a plan and a subscription at Razorpay, and only payments it vouches for count', async () => {
  const calls: Array<{ url: string; body: Record<string, unknown> }> = [];
  const answers: Record<string, unknown> = {
    'POST /v1/plans': { id: 'plan_1' }, 'POST /v1/subscriptions': { id: 'sub_1', status: 'created' }, 'GET /v1/subscriptions/sub_1': { id: 'sub_1', status: 'halted' }, 'POST /v1/subscriptions/sub_1/cancel': { id: 'sub_1', status: 'cancelled' },
    'GET /v1/invoices': { items: [{ payment_id: 'pay_1', status: 'paid' }, { payment_id: 'pay_2', status: 'paid' }, { payment_id: null, status: 'issued' }] },
    'GET /v1/payments/pay_2': { id: 'pay_2', order_id: 'order_2', amount: 50_000, currency: 'INR', status: 'captured', method: 'upi', fee: 100, created_at: 1 },
  };
  let refuse = false;
  const razorpay = new Razorpay({ id: 'rzp_test_1', secret: 'shh' }, 'https://api.razorpay.com', async (url, init) => {
    const { pathname, search } = new URL(String(url));
    calls.push({ url: `${init!.method} ${pathname}${search}`, body: init!.body ? JSON.parse(String(init!.body)) : {} });
    if (refuse) return Response.json({ error: { description: 'Not enabled.' } }, { status: 400 });
    return Response.json(answers[`${init!.method} ${pathname}`] ?? null);
  });
  assert.deepEqual(await razorpay.startMandate({ amount: 50_000, every: 'quarter', times: 4, label: 'Gift to Library', notes: { for: 'gift' } }), { id: 'sub_1' });
  assert.deepEqual(calls[0].body, { period: 'monthly', interval: 3, item: { name: 'Gift to Library', amount: 50_000, currency: 'INR' }, notes: { for: 'gift' } });
  assert.deepEqual([calls[1].body.plan_id, calls[1].body.total_count], ['plan_1', 4]);
  const { status, charges } = await razorpay.mandate('sub_1', new Set(['pay_1']));
  assert.deepEqual([status, charges.map(({ id, orderId, amount }) => [id, orderId, amount])], ['paused', [['pay_2', 'order_2', 50_000]]]);
  await razorpay.stopMandate('sub_1');
  assert.deepEqual([calls.at(-1)!.url, calls.at(-1)!.body], ['POST /v1/subscriptions/sub_1/cancel', { cancel_at_cycle_end: 0 }]);
  refuse = true;
  assert.equal(await razorpay.canRecur(), false);
});

it('files are checked by ending and size, and what is signed says where, once, and of what kind', () => {
  assert.equal(refusal('photo', { name: 'a.JPG', size: 5 }), null);
  assert.match(refusal('photo', { name: 'a.svg', size: 5 })!, /Use one of/);
  assert.match(refusal('document', { name: 'a.pdf', size: 26 * 1_048_576 })!, /25 MB/);
  const store = new CloudinaryStore({ cloud: 'acme', key: 'k', secret: 's' });
  const { url, fields } = store.permit({ kind: 'photo', key: 'event-photos/x' });
  assert.equal(url, 'https://api.cloudinary.com/v1_1/acme/image/upload');
  assert.deepEqual([fields.public_id, fields.type, fields.overwrite, fields.api_key], ['event-photos/x', 'authenticated', 'false', 'k']);
  assert.match(String(fields.allowed_formats), /^jpg/);
  assert.equal(JSON.stringify(fields).includes('"s"'), false);
  const link = store.link({ kind: 'photo', key: 'event-photos/x' }, 480);
  assert.match(link, /^https:\/\/res\.cloudinary\.com\/acme\/image\/authenticated\/s--[\w-]+--\/.*w_480.*\/event-photos\/x/);
});

it('money reads as rupees, with paise only when there are any', () => {
  assert.deepEqual([rupees(118_000), rupees(150), rupees(0), rupees(12_345_600)], ['₹1,180', '₹1.50', 'Free', '₹1,23,456']);
});
