/** Money: paying, being told twice, refunds, invoices, and what each college can see. */
import assert from 'node:assert/strict';
import { isolatedDatabase, it } from '@campus/core/testing/db';
import { helpers, load, status, type Lib } from './support';

let lib: Lib;
isolatedDatabase('alumni-payments', async () => { lib = await load(); });
const { alum, drain, provider, sellingCollege, publish, pay, office } = helpers(() => lib);
const bookingOf = (payment: string) => lib.eventModels.EventBooking.findOne({ payment }).lean();
const paymentOf = async (id: string) => (await lib.paymentModels.Payment.findById(id).lean())!;

it('being told of a payment many times at once makes one ticket, one invoice, and one notice', async () => {
  const { run } = await sellingCollege('Pay A');
  const event = await publish(run);
  const buyer = await alum('Pay A', 2015);
  const { payment, status: held } = await lib.booking.book(buyer, event.id, event.party(1));
  assert.equal(held, 'held');
  const { orderId } = await paymentOf(payment!);
  assert.equal(provider.orders.get(orderId!)!.amount, 168_000);
  assert.equal((await lib.settle.checkPayment(buyer.actor.id, payment!)).status, 'waiting');

  provider.pay(orderId!);
  await Promise.all([...Array.from({ length: 8 }, () => lib.settle.settleReport('Pay A', { orderId })), lib.settle.checkPayment(buyer.actor.id, payment!), lib.settle.sweepPayments(new Date(Date.now() + 3_600_000))]);
  await lib.settle.settleReport('Pay A', { orderId });
  assert.equal((await bookingOf(payment!))!.status, 'confirmed');
  assert.equal(await lib.eventModels.EventBooking.countDocuments({ user: buyer.actor.id }), 1);
  assert.equal((await lib.eventModels.AlumniEvent.findById(event.id).lean())!.taken, 2);
  assert.equal(await lib.paymentModels.Invoice.countDocuments({ payment }), 1);
  assert.equal(await lib.Notice.countDocuments({ user: buyer.actor.id, kind: 'event' }), 1);
  assert.equal(await lib.paymentModels.Refund.countDocuments({ payment }), 0);
});

it('a payment that is not finished, is too small, or belongs to another college changes nothing', async () => {
  const { run } = await sellingCollege('Pay B');
  await sellingCollege('Pay B2');
  const event = await publish(run);
  const buyer = await alum('Pay B', 2015);
  const { payment } = await lib.booking.book(buyer, event.id, event.party());
  const { orderId } = await paymentOf(payment!);
  provider.pay(orderId!, { captured: false });
  provider.pay(orderId!, { amount: 100 });
  await lib.settle.settleReport('Pay B', { orderId });
  assert.equal((await paymentOf(payment!)).status, 'waiting');
  provider.pay(orderId!);
  await lib.settle.settleReport('Pay B2', { orderId });
  assert.equal((await paymentOf(payment!)).status, 'waiting');
  const stranger = await alum('Pay B', 2015);
  await assert.rejects(lib.settle.checkPayment(stranger.actor.id, payment!), status(404));
});

it('paying twice for one order sends the second lot back, once', async () => {
  const { run } = await sellingCollege('Pay C');
  const event = await publish(run);
  const buyer = await alum('Pay C', 2015);
  const { payment } = await lib.booking.book(buyer, event.id, event.party());
  const { orderId } = await paymentOf(payment!);
  const before = provider.sentBack;
  provider.pay(orderId!, { at: new Date(Date.now() - 60_000) });
  provider.pay(orderId!);
  await Promise.all([1, 2, 3].map(() => lib.settle.settleReport('Pay C', { orderId })));
  await drain();
  assert.equal(provider.sentBack - before, 118_000);
  const settled = await paymentOf(payment!);
  assert.deepEqual([settled.refunded, settled.refundable], [0, 118_000]);
  assert.equal((await bookingOf(payment!))!.status, 'confirmed');
  assert.equal(await lib.paymentModels.Invoice.countDocuments({ payment }), 1);
});

it('refunds never come to more than was paid, however many are asked for together', async () => {
  const { run, staff } = await sellingCollege('Pay D');
  const event = await publish(run);
  const buyer = await alum('Pay D', 2015);
  const { payment } = await lib.booking.book(buyer, event.id, event.party());
  await pay(payment!);
  const before = provider.sentBack;
  const ask = (once: string, amount = 50_000) => lib.money.refundPayment(staff, payment!, { amount, reason: 'Goodwill', takeBack: false, once });
  // The same press twice is one refund.
  await Promise.all([ask('press-one'), ask('press-one')]);
  const results = await Promise.allSettled([ask('press-two'), ask('press-three'), ask('press-four')]);
  assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1);
  await drain();
  await drain();
  assert.equal(provider.sentBack - before, 100_000);
  const settled = await paymentOf(payment!);
  assert.deepEqual([settled.refunded, settled.refundable], [100_000, 18_000]);
  assert.equal((await bookingOf(payment!))!.status, 'confirmed');
  const notes = await lib.paymentModels.Invoice.find({ payment, kind: 'credit_note' }).lean();
  assert.deepEqual(notes.map((note) => note.total), [50_000, 50_000]);
  assert.ok(notes.every((note) => note.against?.number.startsWith('AAI/')));

  await lib.money.refundPayment(staff, payment!, { amount: 18_000, reason: 'The rest', takeBack: true, once: 'press-five' });
  assert.equal((await bookingOf(payment!))!.status, 'cancelled');
  assert.equal((await lib.eventModels.AlumniEvent.findById(event.id).lean())!.taken, 0);
});

it('a refund that is refused, or cannot be sent yet, is not lost and not counted', async () => {
  const { run, staff } = await sellingCollege('Pay E');
  const event = await publish(run);
  const buyer = await alum('Pay E', 2015);
  const { payment } = await lib.booking.book(buyer, event.id, event.party());
  await pay(payment!);
  const ask = (once: string) => lib.money.refundPayment(staff, payment!, { amount: 118_000, reason: 'Cannot come', takeBack: false, once });
  const refundState = async () => (await lib.paymentModels.Refund.find({ payment }).sort({ createdAt: 1 }).lean()).map((refund) => refund.status);

  provider.outcome = 'refused';
  await ask('first-try');
  await drain();
  assert.deepEqual(await refundState(), ['failed']);
  assert.equal((await paymentOf(payment!)).refundable, 118_000);

  provider.outcome = 'pending';
  provider.away = true;
  await ask('second-try');
  await drain();
  assert.deepEqual(await refundState(), ['failed', 'asked']);
  provider.away = false;
  await lib.settle.sweepPayments(new Date(Date.now() + 3 * 3_600_000));
  assert.deepEqual(await refundState(), ['failed', 'sent']);
  assert.equal((await paymentOf(payment!)).refunded, 118_000);
  for (const refund of provider.refunds.values()) refund.status = 'processed';
  await lib.settle.sweepPayments();
  assert.deepEqual(await refundState(), ['failed', 'done']);
  assert.equal((await paymentOf(payment!)).refunded, 118_000);
  assert.equal(await lib.paymentModels.Invoice.countDocuments({ payment, kind: 'credit_note' }), 1);
  provider.outcome = 'processed';
});

it('invoice numbers run without gaps when many people pay at once', async () => {
  const { run } = await sellingCollege('Pay F');
  const event = await publish(run, { capacity: 50 });
  const buyers = await Promise.all(Array.from({ length: 12 }, () => alum('Pay F', 2015)));
  const payments: string[] = [];
  for (const buyer of buyers) payments.push((await lib.booking.book(buyer, event.id, event.party())).payment!);
  await Promise.all(payments.map(pay));
  const issued = await lib.paymentModels.Invoice.find({ campus: 'Pay F' }).sort({ n: 1 }).lean();
  assert.deepEqual(issued.map((invoice) => invoice.n), Array.from({ length: 12 }, (_, i) => i + 1));
  assert.match(issued[0].number, /^AAI\/\d{4}\/00001$/);
  assert.ok(issued.every((invoice) => invoice.number.length <= 16 && invoice.lines[0].cgst === 9_000 && invoice.lines[0].igst === 0));
});

it('a college with no GST number gives receipts with no tax, and a venue in another state is charged as one', async () => {
  const { run } = await sellingCollege('Pay G', '');
  const event = await publish(run);
  const { payment } = await lib.booking.book(await alum('Pay G', 2015), event.id, event.party());
  await pay(payment!);
  const receipt = (await lib.paymentModels.Invoice.findOne({ payment }).lean())!;
  assert.deepEqual([receipt.kind, receipt.lines[0].cgst, receipt.lines[0].taxable, receipt.lines[0].gstRate], ['receipt', 0, 118_000, 0]);

  const other = await sellingCollege('Pay H');
  const away = await publish(other.run, { state: '29' });
  const { payment: second } = await lib.booking.book(await alum('Pay H', 2015), away.id, away.party());
  await pay(second!);
  assert.deepEqual((await lib.paymentModels.Invoice.findOne({ payment: second }).lean())!.lines.map((line) => [line.cgst, line.igst]), [[0, 18_000]]);
});

it('one college cannot see or refund another’s payments, invoices or account', async () => {
  const { run } = await sellingCollege('Pay I');
  const other = await sellingCollege('Pay J');
  const event = await publish(run);
  const buyer = await alum('Pay I', 2015);
  const { payment } = await lib.booking.book(buyer, event.id, event.party());
  await pay(payment!);
  const invoice = String((await lib.paymentModels.Invoice.findOne({ payment }).lean())!._id);
  const { readInvoice } = await import('@campus/core/payments/invoices');
  assert.equal((await readInvoice({ payer: buyer.actor.id }, invoice)).total, 118_000);
  assert.equal((await readInvoice({ office: 'Pay I' }, invoice)).total, 118_000);
  await assert.rejects(readInvoice({ office: 'Pay J' }, invoice), status(404));
  await assert.rejects(readInvoice({ payer: other.staff.id }, invoice), status(404));
  await assert.rejects(lib.money.refundPayment(other.staff, payment!, { amount: 100, reason: 'Mine now', takeBack: false, once: 'press-other' }), status(404));
  const list = (campus: string) => lib.money.listPayments(campus, { page: 1, limit: 20 });
  assert.equal((await list('Pay J')).payments.length, 0);
  assert.equal((await list('Pay I')).payments.length, 1);
  const seen = JSON.stringify([await lib.account.paymentSetup('Pay I'), await lib.account.accountOf('Pay I'), await list('Pay I'), await lib.lifecycle.exportAccount(buyer.actor.id)]);
  assert.equal(/secret-secret|keySecret|webhookSecret/.test(seen), false);
  // The only thing anyone is given to keep is the webhook secret, the moment it is made.
  const stored = await lib.paymentModels.PaymentAccount.findOne({ campus: 'Pay I' }).select('+keySecret').lean();
  assert.equal(stored!.keySecret.includes('secret-secret'), false);
});

it('checking against Razorpay finds what we missed, and leaves other sales alone', async () => {
  const { run, staff } = await sellingCollege('Pay K');
  provider.payments.length = 0;
  const event = await publish(run);
  const [first, second] = [await alum('Pay K', 2015), await alum('Pay K', 2015)];
  const { payment: heard } = await lib.booking.book(first, event.id, event.party());
  const { payment: unheard } = await lib.booking.book(second, event.id, event.party());
  await pay(heard!);
  provider.pay((await paymentOf(unheard!)).orderId!);
  provider.payments.push({ id: 'pay_shop', orderId: 'order_shop', amount: 9_900, captured: true, method: 'card', fee: 0, at: new Date() });
  const period = { from: new Date(Date.now() - 3_600_000), to: new Date(Date.now() + 3_600_000), fund: 'main' as const };
  const found = await lib.money.reconcile(staff, period);
  assert.deepEqual([found.matched.count, found.matched.amount, found.fixed.length, found.elsewhere.amount, found.missing.length], [2, 236_000, 1, 9_900, 0]);
  assert.equal((await bookingOf(unheard!))!.status, 'confirmed');
  provider.payments.splice(0, 1);
  assert.deepEqual((await lib.money.reconcile(staff, period)).missing.map((row) => row.id), [heard]);
  const rows = await lib.money.accountRows('Pay K', period);
  assert.equal(rows.length, 3);
  assert.equal(rows[1][13], '1180.00');
});

it('nothing with a price goes on sale without somewhere for the money to go, and no rehearsal copy takes real money', async () => {
  const { staff, run } = await sellingCollege('Pay L');
  await lib.account.disconnectAccount(staff);
  await assert.rejects(publish(run), status(409));
  assert.ok(await publish(run, { ticketTypes: [{ name: 'Alum', who: 'alum', price: 0, gstRate: 0, limit: 0 }], maxGuests: 0 }).catch((error) => { throw error; }));
  const { env } = await import('@campus/core/env');
  const was = env.isStaging;
  Object.assign(env, { isStaging: true });
  await assert.rejects(lib.account.connectAccount(await office('Pay L'), { keyId: 'rzp_live_abc12345', keySecret: 'secret-secret' }), status(422));
  Object.assign(env, { isStaging: was });
});
