/** Colleges paying for the platform: from a trial to a paid plan, by themselves, and what happens when they do not. */
import assert from 'node:assert/strict';
import { isolatedDatabase, it } from '@campus/core/testing/db';
import type { Actor } from '@campus/core/api/handler';
import { helpers, load, status, type Lib } from './support';

let lib: Lib;
isolatedDatabase('alumni-billing', async () => { lib = await load(); });
const { alum, actor, college, provider, pay } = helpers(() => lib);
const DAY = 86_400_000;
const billTo = { name: 'A College Trust', address: '1 Campus Road', gstin: '', state: '27' };
let n = 0;

async function person(campus: string, role: Actor['role'], over: Partial<Actor> = {}): Promise<Actor> {
  const user = await lib.User.create({ name: `Person ${(n += 1)}`, email: `billing${n}@x.edu`, password: 'password1234', campus, batch: 'Staff', year: 2, role, memberships: [{ campus, role, batch: 'Staff', year: 2 }] });
  return { ...actor(user, campus, role), isAdmin: role === 'admin', isAlumniOffice: true, ...over };
}
const admin = (campus: string) => person(campus, 'admin');
/** Ended `days` ago, or ends in that many when negative. */
const trialEnding = async (campus: string, days: number) => {
  await lib.Institute.updateOne({ key: campus }, { $set: { pilot: { startedAt: new Date(Date.now() - (days + 56) * DAY), weeks: 8, goals: { joined: 50, returned: 50, answered: 50 } } } });
  lib.institutes.forget();
};
const standing = async (campus: string) => { lib.institutes.forget(); return (await lib.billing.standingFor((await lib.institutes.byKey(campus))!)).standing.state; };
const run = () => lib.billing.COLLEGE_PLANS.run();
let operator: Actor;
const price = (over: object = {}) => ({ name: 'Standard', about: '', plan: 'standard' as const, apps: { student: true, alumni: true }, price: 10_000_000, college: null, ...over });

it('charges nobody until prices and a way to pay are in place and charging is opened', async () => {
  lib.account.usePaymentProvider(() => provider);
  await college('Bill A');
  operator = await person('Bill A', 'admin', { isOperator: true });
  await trialEnding('Bill A', 400);
  await run();
  assert.equal(await standing('Bill A'), 'free');
  const mine = await admin('Bill A');
  assert.deepEqual([(await lib.billing.myPlan(mine)).open, (await lib.billing.myPlan(mine)).offerings], [false, []]);
  await assert.rejects(lib.billing.setCharging(operator, true), status(409));
  const us = lib.billing.asPlatform(operator);
  await lib.account.saveBilling(us, { legalName: 'Platform Pvt Ltd', address: '2 Tech Park', gstin: '27AAPFU0939F1ZV', state: '27', prefix: 'MB', sac: { event: '', dues: '', plan: '998439' } });
  await assert.rejects(lib.billing.setCharging(operator, true), status(409));
  await lib.account.connectAccount(us, { keyId: 'rzp_test_platform1', keySecret: 'secret-secret' });
  await lib.billing.saveRules(operator, { gstRate: 18, graceDays: 15, payWithinDays: 30, contact: 'billing@platform.example', bank: { name: 'Platform Pvt Ltd', account: '1234567890', ifsc: 'HDFC0001234', bank: 'HDFC Bank' } });
  await assert.rejects(lib.billing.setCharging(operator, true), status(409));
  await lib.billing.addOffering(operator, price());
  await lib.billing.setCharging(operator, true);
  // Its trial was over long ago, but nobody has had a chance to pay until now.
  assert.equal(await standing('Bill A'), 'grace');
  // For the rest of these, charging has been going on for a while.
  await lib.billingModels.PlatformBilling.updateOne({}, { $set: { openedAt: new Date(Date.now() - 300 * DAY) } });
});

it('takes a college from trial to a paid plan with nobody’s help', async () => {
  await college('Bill B');
  await trialEnding('Bill B', -5);
  const by = await admin('Bill B');
  const before = await lib.billing.myPlan(by);
  assert.deepEqual([before.standing.state, before.canBuy, before.rate, before.offerings.map(({ total }) => total)], ['trial', true, 18, [11_800_000]]);
  const { payment } = await lib.billing.buyPlan(by, { offering: before.offerings[0].id, how: 'online', billTo: { ...billTo, state: '24' } });
  assert.equal((await lib.Pay.readCheckout(by.id, payment!)).keyId, 'rzp_test_platform1');
  await pay(payment!);
  await pay(payment!);
  const after = await lib.billing.myPlan(by);
  assert.deepEqual([after.standing.state, after.current?.name, after.canBuy, after.paid.length], ['paid', 'Standard', false, 1]);
  assert.equal((await lib.institutes.byKey('Bill B'))!.plan, 'standard');
  const invoice = await lib.Pay.readInvoice({ billedTo: 'Bill B' }, after.paid[0].invoices[0].id);
  assert.deepEqual([invoice.kind, invoice.number.slice(0, 4), invoice.buyer.name, invoice.total], ['invoice', 'MBI/', 'A College Trust', 11_800_000]);
  // Another state, so the tax is all IGST.
  assert.deepEqual([invoice.lines[0].taxable, invoice.lines[0].igst, invoice.lines[0].cgst, invoice.lines[0].sac], [10_000_000, 1_800_000, 0, '998439']);
  await assert.rejects(lib.Pay.readInvoice({ billedTo: 'Bill A' }, invoice.id), status(404));
  await assert.rejects(lib.Pay.readInvoice({ office: 'Bill B' }, invoice.id), status(404), 'it is not one of the college’s own invoices');
  assert.equal((await lib.money.listPayments('Bill B', { page: 1, limit: 25 })).payments.length, 0);
  await assert.rejects(lib.billing.buyPlan(by, { offering: before.offerings[0].id, how: 'online', billTo }), status(409), 'the next year is not for sale yet');

  // Renewing in the last three months adds to the end.
  const near = new Date(Date.now() + 30 * DAY);
  await lib.billingModels.CollegePlan.updateOne({ campus: 'Bill B' }, { $set: { endsAt: near } });
  await pay((await lib.billing.buyPlan(by, { offering: before.offerings[0].id, how: 'online', billTo })).payment!);
  const renewed = (await lib.billingModels.CollegePlan.findOne({ campus: 'Bill B' }).lean())!;
  assert.deepEqual([renewed.terms.length, Math.round((renewed.endsAt!.getTime() - near.getTime()) / DAY) >= 365], [2, true]);
});

it('takes a bank transfer: a bill to pay from, the money matched, tax kept back counted', async () => {
  await college('Bill C');
  await trialEnding('Bill C', 20);
  await run();
  assert.equal(await standing('Bill C'), 'limited');
  const by = await admin('Bill C');
  const [offering] = (await lib.billing.myPlan(by)).offerings;
  await lib.billing.buyPlan(by, { offering: offering.id, how: 'bank', billTo });
  // Asking to pay is enough to be let on while the transfer is on its way.
  assert.equal(await standing('Bill C'), 'grace');
  assert.equal((await lib.institutes.byKey('Bill C'))!.limited, false);
  await lib.billing.buyPlan(by, { offering: offering.id, how: 'bank', billTo });
  const { asked } = await lib.billing.myPlan(by);
  assert.deepEqual([asked.length, asked[0].invoices], [1, []], 'asking again replaces the first');
  assert.equal((await lib.billing.readProforma({ billedTo: 'Bill C' }, asked[0].id)).bank.account, '1234567890');
  await assert.rejects(lib.billing.readProforma({ billedTo: 'Bill B' }, asked[0].id), status(404));
  await assert.rejects(lib.Pay.readCheckout(by.id, asked[0].id), status(404), 'it cannot also be paid online');

  const { number } = await lib.billing.invoiceFirst(operator, asked[0].id);
  await assert.rejects(lib.billing.withdrawTransfer(by, asked[0].id), status(409));
  await assert.rejects(lib.billing.transferReceived(operator, asked[0].id, { reference: 'UTR99', at: new Date(), withheld: 9_000_000 }), status(422));
  await lib.billing.transferReceived(operator, asked[0].id, { reference: 'UTR99', at: new Date(), withheld: 1_000_000 });
  await assert.rejects(lib.billing.transferReceived(operator, asked[0].id, { reference: 'UTR99', at: new Date(), withheld: 0 }), status(404));
  const after = await lib.billing.myPlan(by);
  assert.deepEqual([after.standing.state, after.asked.length, after.paid[0].invoices.map((invoice) => invoice.number)], ['paid', 0, [number]], 'one invoice, whichever came first');
  assert.equal(await lib.Audit.countDocuments({ campus: 'Bill C', action: 'college.plan_paid' }), 1);
});

it('cancels an invoice nobody paid with a credit note, and leaves no gap in the numbers', async () => {
  await college('Bill D');
  await trialEnding('Bill D', 1);
  const by = await admin('Bill D');
  const [offering] = (await lib.billing.myPlan(by)).offerings;
  await lib.billing.buyPlan(by, { offering: offering.id, how: 'bank', billTo });
  const [asked] = (await lib.billing.myPlan(by)).asked;
  await lib.billing.invoiceFirst(operator, asked.id);
  await lib.billing.letTransferGo(operator, asked.id);
  const papers = await lib.paymentModels.Invoice.find({ payment: asked.id }).sort({ issuedAt: 1 }).lean();
  assert.deepEqual(papers.map(({ kind, total }) => [kind, total]), [['invoice', 11_800_000], ['credit_note', 11_800_000]]);
  assert.equal((await lib.billing.myPlan(by)).asked.length, 0);
  const all = await lib.paymentModels.Invoice.find({ campus: '@platform', kind: 'invoice' }).sort({ n: 1 }).distinct('n');
  assert.deepEqual(all, all.map((_, i) => i + 1));
});

it('holds back a college whose plan has ended without shutting anyone out', async () => {
  await college('Bill E');
  const member = await alum('Bill E', 2015);
  await trialEnding('Bill E', 16);
  const by = await admin('Bill E');
  await run();
  await run();
  const told = await lib.Notice.find({ user: by.id, kind: 'college_plan' }).lean();
  assert.deepEqual(told.map(({ title }) => title), ['Your college’s plan has ended'], 'told once');
  await assert.rejects(lib.usage.assertRoomForMember('Bill E'), /plan has ended/);
  assert.equal(await lib.usage.takeUsage('Bill E', 'emails', 1), false);
  // Everyone already there carries on, and can still take their data or leave.
  assert.ok((await lib.member.memberOf(member.actor)).profile);
  assert.ok(await lib.lifecycle.exportAccount(member.actor.id));
  // A longer trial, or a price agreed with them alone, and they are back.
  await trialEnding('Bill E', -10);
  await run();
  assert.equal(await lib.usage.takeUsage('Bill E', 'emails', 1), true);
  await lib.billing.addOffering(operator, price({ name: 'Founding college', price: 5_000_000, college: 'Bill E' }));
  assert.deepEqual((await lib.billing.myPlan(by)).offerings.map(({ name, agreed }) => [name, agreed]), [['Founding college', true], ['Standard', false]]);
  const elsewhere = await lib.billing.myPlan(await admin('Bill D'));
  assert.deepEqual(elsewhere.offerings.map(({ name }) => name), ['Standard']);
  const agreed = (await lib.billing.myPlan(by)).offerings[0].id;
  await assert.rejects(lib.billing.buyPlan(await admin('Bill D'), { offering: agreed, how: 'online', billTo }), status(404));
});

it('never closes an app on a click: one a plan leaves out is flagged for a person to deal with', async () => {
  await college('Bill G');
  await trialEnding('Bill G', 1);
  const by = await admin('Bill G');
  await lib.billing.addOffering(operator, price({ name: 'Alumni only', price: 1_000_000, apps: { student: false, alumni: true }, college: 'Bill G' }));
  const offering = (await lib.billing.myPlan(by)).offerings.find(({ name }) => name === 'Alumni only')!;
  await pay((await lib.billing.buyPlan(by, { offering: offering.id, how: 'online', billTo })).payment!);
  assert.deepEqual((await lib.institutes.byKey('Bill G'))!.apps, { student: true, alumni: true });
  assert.deepEqual((await lib.billing.billingDesk()).colleges.find(({ key }) => key === 'Bill G')!.unpaidApps, ['student']);
});

it('gives the year back with the money', async () => {
  await college('Bill F');
  await trialEnding('Bill F', 30);
  const by = await admin('Bill F');
  const { offerings } = await lib.billing.myPlan(by);
  const { payment } = await lib.billing.buyPlan(by, { offering: offerings[0].id, how: 'online', billTo });
  await pay(payment!);
  assert.equal(await standing('Bill F'), 'paid');
  await lib.money.refundPayment(lib.billing.asPlatform(operator), payment!, { amount: 11_800_000, reason: 'Not for them', takeBack: true, once: 'kkkkkkkk' });
  assert.equal(await standing('Bill F'), 'limited');
  assert.equal((await lib.institutes.byKey('Bill F'))!.limited, true);
  // Charging can be stopped altogether, and everyone is free again.
  await lib.billing.setCharging(operator, false);
  assert.deepEqual([await standing('Bill F'), (await lib.institutes.byKey('Bill F'))!.limited], ['free', false]);
});
