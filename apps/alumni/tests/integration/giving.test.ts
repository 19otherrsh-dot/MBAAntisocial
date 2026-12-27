/** Donations: given, promised, collected by the bank, received on paper, and reported to the tax department. */
import assert from 'node:assert/strict';
import { isolatedDatabase, it } from '@campus/core/testing/db';
import type { Actor } from '@campus/core/api/handler';
import type { GiveInput } from '@campus/core/giving/give';
import { helpers, load, status, type Lib } from './support';
import { allOf } from '@campus/core/batches';

let lib: Lib;
isolatedDatabase('alumni-giving', async () => { lib = await load(); });
const { alum, provider, sellingCollege, pay } = helpers(() => lib);
const DAY = 86_400_000;
const PAN = 'ABCDE1234F';
const donor = (over: Partial<GiveInput['donor']> = {}): GiveInput['donor'] => ({ name: 'Asha Rao', citizen: true, claim: true, idType: 'pan', id: PAN, keepId: false, address: '1 Lake Road', city: 'Pune', state: 'Maharashtra', country: 'India', pin: '411001', ...over });
const nobody = donor({ claim: false, id: '', address: '', city: '', state: '', pin: '' });

/** A college ready to take gifts, with one appeal open. */
async function raising(name: string, over: object = {}, setup: object = {}) {
  const { staff } = await sellingCollege(name);
  await lib.giving.saveSetup(staff, { pan: 'AAATI1234F', approval: 'AAATI1234F20214', approvedUntil: null, fcra: '', extra: '', auto: false, ...setup });
  const { id } = await lib.giving.createAppeal(staff, { title: 'Library fund', about: '', goal: 10_000_000, suggested: [], giftType: 'general', endsAt: null, contest: true, wall: true, foreign: false, ...over });
  await lib.giving.openAppeal(staff, id);
  const give = (by: Actor, input: Partial<GiveInput> = {}, gradYear: number | null = 2015) => lib.giving.give(by, gradYear, { appeal: id, amount: 500_000, shown: 'named', donor: donor(), ...input });
  const see = (by: Actor) => lib.giving.readAppeal({ id: by.id, campus: by.campus, gradYear: null }, id);
  return { staff, id, give, see };
}
const gifts = (where: object = {}) => lib.givingModels.Gift.find(where).lean();
const pledge = (id: unknown) => lib.givingModels.Pledge.findById(id).lean();

it('takes a gift, gives a receipt, and says nothing about the amount to anyone else', async () => {
  const { staff, id, give, see } = await raising('Give A');
  const [asha, ravi] = [await alum('Give A', 2015, { name: 'Asha' }), await alum('Give A', 2016)];
  // The list has the name on the account, whatever is typed for the receipt.
  const { payment } = await give(asha.actor);
  assert.equal((await see(ravi.actor)).raised, 0, 'nothing counts until it is paid');
  await pay(payment!);
  await pay(payment!);
  const page = await see(ravi.actor);
  assert.deepEqual([page.raised, page.givers, page.wall], [500_000, 1, [{ name: 'Asha', gradYear: 2015 }]]);
  // One giver from a batch is a person, so the batch has no figures yet.
  assert.deepEqual(page.batches, [{ gradYear: 2015, givers: null, share: null, raised: null }]);

  const mine = await lib.giving.myGiving(asha.actor.id, 'Give A');
  const receipt = await lib.Pay.readInvoice({ payer: asha.actor.id }, mine.gifts[0].papers[0].id);
  assert.deepEqual([receipt.kind, receipt.number.slice(0, 4), receipt.total, receipt.test], ['donation', 'AAD/', 500_000, true]);
  assert.deepEqual([receipt.donation!.pan, receipt.donation!.donorId, receipt.donation!.purpose], ['AAATI1234F', 'PAN ••••••234F', 'Library fund']);
  assert.match(receipt.donation!.note, /section 133/);
  await assert.rejects(lib.Pay.readInvoice({ payer: ravi.actor.id }, receipt.id), status(404));
  assert.equal(await lib.Notice.countDocuments({ user: asha.actor.id, kind: 'giving' }), 1);

  // The number is sealed, and no list ever has it.
  const raw = JSON.stringify([await lib.givingModels.Gift.collection.find({}).toArray(), await lib.paymentModels.Invoice.collection.find({}).toArray(), await lib.giving.listGifts('Give A', { show: 'given', page: 1, limit: 25 }), mine, page]);
  assert.ok(!raw.includes(PAN));

  // A gift goes back whole, and off the appeal, with its receipt cancelled.
  await assert.rejects(lib.money.refundPayment(staff, payment!, { amount: 100_000, reason: 'Changed mind', takeBack: false, once: 'aaaaaaaa' }), status(422));
  await lib.money.refundPayment(staff, payment!, { amount: 500_000, reason: 'Changed mind', takeBack: false, once: 'bbbbbbbb' });
  assert.deepEqual([(await see(ravi.actor)).raised, (await see(ravi.actor)).wall], [0, []]);
  assert.equal((await lib.giving.givingDesk('Give A')).appeals.find((appeal) => appeal.id === id)!.givers, 0);
});

it('names only those who agree, and lets them change their mind', async () => {
  const { give, see } = await raising('Give B');
  const people = await Promise.all([1, 2, 3, 4, 5, 6].map((n) => alum('Give B', 2015, { name: `Person ${n}` })));
  for (const [i, person] of people.entries()) await pay((await give(person.actor, { shown: i < 2 ? 'hidden' : 'named', donor: donor({ name: `Person ${i + 1}` }) })).payment!);
  const page = await see(people[0].actor);
  assert.deepEqual(page.wall.map(({ name }) => name).sort(), ['Person 3', 'Person 4', 'Person 5', 'Person 6']);
  assert.deepEqual(page.batches, [{ gradYear: 2015, givers: 6, share: 100, raised: 3_000_000 }]);
  const [gift] = (await lib.giving.myGiving(people[2].actor.id, 'Give B')).gifts;
  await lib.giving.changeGift(people[2].actor, { action: 'show', id: gift.id, shown: 'hidden' });
  assert.equal((await see(people[0].actor)).wall.length, 3);
  await assert.rejects(lib.giving.changeGift(people[0].actor, { action: 'show', id: gift.id, shown: 'named' }), status(404));
});

it('asks for tax details later when they were left out, and remembers them next time', async () => {
  const { give } = await raising('Give C');
  const asha = await alum('Give C', 2015);
  await pay((await give(asha.actor, { donor: nobody })).payment!);
  const summary = await lib.giving.statementSummary('Give C', lib_taxYear());
  assert.equal(summary.test, 1, 'practice money is never reported');
  const [gift] = (await lib.giving.myGiving(asha.actor.id, 'Give C')).gifts;
  assert.equal(gift.canAddTax, true);
  await lib.giving.changeGift(asha.actor, { action: 'tax', id: gift.id, donor: donor() });
  const after = (await lib.giving.myGiving(asha.actor.id, 'Give C')).gifts[0];
  assert.deepEqual([after.canAddTax, after.donor.idTail], [false, '234F']);
  await assert.rejects(lib.giving.changeGift(asha.actor, { action: 'tax', id: gift.id, donor: donor() }), status(409));
  // Next time the number does not have to be typed, and is not sent to the browser to manage that.
  await pay((await give(asha.actor, { donor: donor({ id: '', keepId: true }) })).payment!);
  assert.equal((await gifts({ user: asha.actor.id, 'donor.idTail': '234F' })).length, 2);
  // Someone else cannot use it by asking to keep a number they never gave.
  const ravi = await alum('Give C', 2016);
  await assert.rejects(give(ravi.actor, { donor: donor({ id: '', keepId: true }) }), status(422));
});
const lib_taxYear = () => { const now = new Date(Date.now() + 5.5 * 3_600_000); return now.getUTCMonth() >= 3 ? now.getUTCFullYear() : now.getUTCFullYear() - 1; };

it('keeps foreign gifts out of the ordinary account, and takes them only into the registered one', async () => {
  const { staff, id, give, see } = await raising('Give D');
  const mia = await alum('Give D', 2015);
  const abroad = donor({ citizen: false, idType: 'passport', id: 'X1234567', country: 'United States' });
  await assert.rejects(give(mia.actor, { donor: abroad }), status(409));
  const appeal = { title: 'Library fund', about: '', goal: 0, suggested: [], giftType: 'general' as const, endsAt: null, contest: false, wall: true, foreign: true };
  await assert.rejects(lib.giving.updateAppeal(staff, id, appeal), status(422));
  await lib.giving.saveSetup(staff, { pan: 'AAATI1234F', approval: '', approvedUntil: null, fcra: '231660123', extra: '', auto: false });
  await assert.rejects(lib.account.connectAccount(staff, { keyId: 'rzp_test_abc12345', keySecret: 'secret-secret' }, 'foreign'), status(422), 'the same keys would mix the two');
  await lib.account.connectAccount(staff, { keyId: 'rzp_test_foreign1', keySecret: 'secret-secret' }, 'foreign');
  await lib.giving.updateAppeal(staff, id, appeal);
  const { payment } = await give(mia.actor, { donor: abroad });
  const opened = await lib.paymentModels.Payment.findById(payment).lean();
  assert.equal(opened!.fund, 'foreign');
  assert.equal((await lib.Pay.readCheckout(mia.actor.id, payment!)).keyId, 'rzp_test_foreign1');
  await pay(payment!);
  const receipt = await lib.Pay.readInvoice({ payer: mia.actor.id }, (await lib.giving.myGiving(mia.actor.id, 'Give D')).gifts[0].papers[0].id);
  assert.match(receipt.donation!.note, /foreign contribution, under FCRA registration 231660123/);
  // An Indian citizen living abroad gives like anyone else.
  assert.equal((await lib.paymentModels.Payment.findById((await give(mia.actor, { donor: donor({ country: 'United States' }) })).payment).lean())!.fund, 'main');
  assert.equal((await see(mia.actor)).raised, 500_000);
  // Checking each account looks only at its own.
  const period = { from: new Date(Date.now() - DAY), to: new Date(Date.now() + DAY) };
  assert.deepEqual([(await lib.money.reconcile(staff, { ...period, fund: 'main' })).missing.length], [0]);
  // Asked for outright on paper gifts too.
  const paper = { appeal: id, amount: 100_000, how: 'bank' as const, reference: 'UTR1', at: new Date(), email: '', gradYear: null, shown: 'hidden' as const, once: 'cccccccc' };
  await assert.rejects(lib.giving.recordGift(staff, { ...paper, fund: 'main', donor: abroad }), status(422));
  await assert.rejects(lib.giving.recordGift(staff, { ...paper, fund: 'foreign', donor: donor() }), status(422));
});

it('records what came on paper, once, and reports the year to the tax department', async () => {
  const { staff, id } = await raising('Give E');
  const paper = (over: object) => ({ appeal: id, amount: 1_000_000, how: 'cheque' as const, reference: '000123', at: new Date(), fund: 'main' as const, email: 'asha@example.com', gradYear: 1998, shown: 'named' as const, donor: donor(), once: 'dddddddd', ...over });
  const { receipt } = await lib.giving.recordGift(staff, paper({}));
  assert.ok(receipt);
  // One that arrived earlier says so: the day decides its tax year.
  const earlier = new Date(Date.now() - 3 * DAY);
  const back = await lib.giving.recordGift(staff, paper({ once: 'zzzzzzzz', donor: donor({ id: 'ZZZZZ9999Z' }), email: 'z@example.com', at: earlier, amount: 100_000 }));
  const paperwork = await lib.Pay.readInvoice({ office: 'Give E' }, back.receipt!);
  assert.deepEqual([paperwork.donation!.receivedAt.getTime(), paperwork.donation!.reference], [earlier.getTime(), '000123']);
  await lib.money.refundPayment(staff, String(paperwork.payment), { amount: 100_000, reason: 'Entered to test the date', takeBack: false, once: 'yyyyyyyy' });
  await assert.rejects(lib.giving.recordGift(staff, paper({})), status(409));
  await lib.giving.recordGift(staff, paper({ once: 'eeeeeeee', amount: 250_000 }));
  await lib.giving.recordGift(staff, paper({ once: 'ffffffff', how: 'cash', reference: '', amount: 300_000 }));
  await lib.giving.recordGift(staff, paper({ once: 'gggggggg', donor: nobody, email: '' }));
  await assert.rejects(lib.giving.recordGift(staff, paper({ once: 'hhhhhhhh', at: new Date('2026-03-31T10:00:00Z') })), status(422));
  await assert.rejects(lib.giving.recordGift(staff, paper({ once: 'iiiiiiii', reference: '' })), status(422));
  assert.equal((await lib.giving.givingDesk('Give E')).appeals[0].givers, 2);

  const year = lib_taxYear();
  const summary = await lib.giving.statementSummary('Give E', year);
  assert.deepEqual([summary.ready, summary.short, summary.bigCash, summary.test], [{ gifts: 3, lines: 2, amount: 1_550_000 }, { gifts: 1, amount: 1_000_000 }, 1, 0]);
  const [heads, ...rows] = await lib.giving.statementFile(staff, year);
  assert.equal(heads.length, 10);
  assert.deepEqual(rows.map((row) => [row[0], row[2], row[3], row[9]]), [[1, '1-Permanent Account Number', PAN, '12500.00'], [2, '1-Permanent Account Number', PAN, '3000.00']]);
  assert.equal(await lib.Audit.countDocuments({ campus: 'Give E', action: 'giving.statement' }), 1);
  const list = await lib.giving.giftRows('Give E', year);
  assert.equal(list.length, 5);
  assert.ok(!JSON.stringify(list).includes(PAN), 'the list that gets passed around has only the ends of numbers');
  assert.equal((await lib.giving.statementSummary('Give E', year - 1)).ready.gifts, 0);
  const { giving } = await lib.report.officeReport('Give E', 30, new Date(Date.now() + 1000));
  assert.deepEqual(giving, { raised: 2_550_000, gifts: 4, givers: 2, open: 1, promised: 0 });

  // Cash on paper goes back on paper: recorded, with the receipt cancelled, and nothing asked of Razorpay.
  const sent = provider.refunds.size;
  const cash = (await lib.money.listPayments('Give E', { page: 1, limit: 25 })).payments.find((payment) => payment.method === 'cash')!;
  assert.deepEqual([cash.byHand, cash.wholeOnly], [true, true]);
  await lib.money.refundPayment(staff, cash.id, { amount: 300_000, reason: 'Counted twice', takeBack: false, once: 'jjjjjjjj' });
  assert.equal(provider.refunds.size, sent);
  assert.deepEqual((await lib.giving.statementSummary('Give E', year)).ready, { gifts: 2, lines: 1, amount: 1_250_000 });
});

it('keeps a promise in parts, reminds when one is due, and stops when asked', async () => {
  const { give } = await raising('Give F');
  const asha = await alum('Give F', 2015);
  const starts = new Date(Date.now() + 2 * DAY);
  const { pledge: id, payment } = await give(asha.actor, { again: { every: 'month', times: 2, auto: false }, startsOn: starts });
  assert.equal(payment, undefined, 'nothing to pay today');
  const due = async (now: Date) => (await allOf(lib.giving.giftDue.collect(now))).filter(({ notification }) => String(notification.user) === asha.actor.id).map(({ key }) => key.split(':').pop());
  assert.deepEqual([await due(new Date()), await due(new Date(starts.getTime() + DAY)), await due(new Date(starts.getTime() + 10 * DAY)), await due(new Date(starts.getTime() + 15 * DAY)), await due(new Date(starts.getTime() + 60 * DAY))], [['soon'], ['due'], [], ['late'], []]);
  await pay((await lib.giving.giveNext(asha.actor, id!)).payment);
  assert.deepEqual([(await pledge(id))!.given, (await pledge(id))!.status, (await pledge(id))!.nextOn! > starts], [1, 'active', true]);
  await pay((await lib.giving.giveNext(asha.actor, id!)).payment);
  assert.deepEqual([(await pledge(id))!.given, (await pledge(id))!.status, (await pledge(id))!.nextOn], [2, 'done', undefined]);
  await assert.rejects(lib.giving.giveNext(asha.actor, id!), status(404));

  // Repeating from today: only a promise once the first has been paid.
  const again = await give(asha.actor, { again: { every: 'year', times: null, auto: false } });
  assert.equal((await lib.giving.myGiving(asha.actor.id, 'Give F')).pledges.length, 1);
  await pay(again.payment!);
  const yearly = (await lib.giving.myGiving(asha.actor.id, 'Give F')).pledges.find((each) => each.status === 'active')!;
  await assert.rejects(lib.giving.stopPledge({ id: String((await alum('Give F', 2016)).actor.id), campus: 'Give F' }, yearly.id), status(404));
  await lib.giving.stopPledge(asha.actor, yearly.id);
  assert.equal((await pledge(yearly.id))!.status, 'stopped');
});

it('lets the bank collect a regular gift, notices each one once, and really stops it', async () => {
  provider.recurring = false;
  const auto = { pan: 'AAATI1234F', approval: '', approvedUntil: null, fcra: '', extra: '', auto: true };
  await assert.rejects(raising('Give G0', {}, { auto: true }), status(422));
  provider.recurring = true;
  const { staff, give, see } = await raising('Give G', {}, auto);
  const asha = await alum('Give G', 2015);
  const { payment } = await give(asha.actor, { again: { every: 'month', times: null, auto: true } });
  const checkout = await lib.Pay.readCheckout(asha.actor.id, payment!);
  assert.ok(checkout.mandate && !checkout.orderId);
  assert.equal(await lib.settle.settle((await lib.paymentModels.Payment.findById(payment).lean())!), 'waiting');
  provider.charge(checkout.mandate);
  // The browser, the report and the hourly look all arrive together.
  await Promise.all([1, 2, 3].map(() => lib.settle.settleReport('Give G', { mandateId: checkout.mandate })));
  assert.deepEqual([(await see(asha.actor)).raised, (await gifts({ campus: 'Give G' })).length], [500_000, 1]);
  provider.charge(checkout.mandate, new Date(Date.now() + 1000));
  await Promise.all([1, 2, 3].map(() => lib.settle.collect('Give G', checkout.mandate)));
  const both = await gifts({ campus: 'Give G' });
  assert.deepEqual([both.length, both.every((gift) => gift.status === 'given' && gift.donor.idTail === '234F'), (await see(asha.actor)).givers], [2, true, 1]);
  assert.equal(await lib.paymentModels.Invoice.countDocuments({ campus: 'Give G', kind: 'donation' }), 2);
  const [regular] = (await lib.giving.myGiving(asha.actor.id, 'Give G')).pledges;
  assert.deepEqual([regular.auto, regular.given], [true, 2]);
  await assert.rejects(lib.giving.giveNext(asha.actor, regular.id), status(409));
  await assert.rejects(lib.giving.assertNothingStanding('Give G'), status(409));

  // Not stopped until the bank has been told.
  provider.away = true;
  await assert.rejects(lib.giving.stopPledge(asha.actor, regular.id), status(503));
  // Nor is the account deleted while money could still be taken.
  await assert.rejects(lib.lifecycle.deleteAccount(asha.actor.id));
  assert.ok(await lib.User.exists({ _id: asha.actor.id }));
  provider.away = false;
  await lib.giving.stopPledge(asha.actor, regular.id);
  assert.deepEqual([provider.mandates.get(checkout.mandate)!.status, (await pledge(regular.id))!.status], ['ended', 'stopped']);
  await lib.giving.assertNothingStanding('Give G');
  void staff;

  // One the bank gives up on is over here as well, and is made to be over there.
  const second = await give(asha.actor, { again: { every: 'month', times: null, auto: true } });
  const { mandate } = await lib.Pay.readCheckout(asha.actor.id, second.payment!);
  provider.charge(mandate);
  await lib.settle.collect('Give G', mandate);
  provider.mandates.get(mandate)!.status = 'paused';
  await lib.settle.collect('Give G', mandate);
  await lib.giving.STANDING_GIFTS.run();
  assert.equal(provider.mandates.get(mandate)!.status, 'ended');
});

it('stays closed until it is ready, and with real keys until an accountant has looked', async () => {
  const { staff } = await sellingCollege('Give H');
  const appeal = { title: 'Lab', about: '', goal: 0, suggested: [], giftType: 'corpus' as const, endsAt: null, contest: false, wall: false, foreign: false };
  const { id } = await lib.giving.createAppeal(staff, appeal);
  await assert.rejects(lib.giving.openAppeal(staff, id), /PAN/);
  const setup = { pan: 'AAATI1234F', approval: '', approvedUntil: null, fcra: '', extra: '', auto: false };
  await lib.giving.saveSetup(staff, setup);
  await lib.account.connectAccount(staff, { keyId: 'rzp_live_abc12345', keySecret: 'secret-secret' });
  await assert.rejects(lib.giving.openAppeal(staff, id), /accountant/);
  await lib.giving.markChecked(staff, { accountant: 'Mehta and Co' });
  // Changing what the receipt says means it has to be looked at again.
  await lib.giving.saveSetup(staff, { ...setup, extra: 'Thank you' });
  await assert.rejects(lib.giving.openAppeal(staff, id), /accountant/);
  await lib.giving.markChecked(staff, { accountant: 'Mehta and Co' });
  await lib.giving.openAppeal(staff, id);
  const asha = await alum('Give H', 2015);
  const { payment } = await lib.giving.give(asha.actor, 2015, { appeal: id, amount: 100_000, shown: 'named', donor: donor() });
  await pay(payment!);
  await assert.rejects(lib.giving.updateAppeal(staff, id, { ...appeal, giftType: 'general' }), status(422));
  await lib.giving.closeAppeal(staff, id);
  await assert.rejects(lib.giving.give(asha.actor, 2015, { appeal: id, amount: 100_000, shown: 'named', donor: donor() }), status(409));
  // Another college sees none of it.
  const other = await sellingCollege('Give I');
  await assert.rejects(lib.giving.closeAppeal(other.staff, id), status(404));
  await assert.rejects(lib.giving.readAppeal({ id: asha.actor.id, campus: 'Give I', gradYear: null }, id), status(404));
  assert.equal((await lib.giving.listGifts('Give I', { show: 'given', page: 1, limit: 25 })).gifts.length, 0);
});

it('gives people their whole record, and forgets them without losing the college’s accounts', async () => {
  const { give, see } = await raising('Give J');
  const asha = await alum('Give J', 2015);
  await pay((await give(asha.actor)).payment!);
  await give(asha.actor, { again: { every: 'month', times: 3, auto: false }, startsOn: new Date(Date.now() + DAY) });
  const copy = JSON.stringify(await lib.lifecycle.exportAccount(asha.actor.id));
  assert.ok(copy.includes(PAN), 'their own number is theirs to have');
  assert.ok(!copy.includes('idSealed'));
  await lib.lifecycle.deleteAccount(asha.actor.id);
  const other = await alum('Give J', 2016);
  const page = await see(other.actor);
  assert.deepEqual([page.raised, page.givers, page.wall], [500_000, 1, []]);
  const [kept] = await gifts({ campus: 'Give J' });
  assert.deepEqual([kept.user, kept.donor.name, kept.donorKey.startsWith('gone:')], [undefined, 'Asha Rao', true]);
  assert.equal(await lib.givingModels.Pledge.countDocuments({ campus: 'Give J' }), 0);
});

it('the data migration puts everything from before into the main account, and can be undone', async () => {
  const { staff } = await sellingCollege('Give K');
  const db = lib.paymentModels.PaymentAccount.db.db!;
  const migration = await import('../../../../migrations/20261225000100-payment-funds.cjs').then((module) => module.default as Record<'up' | 'down', (on: typeof db) => Promise<void>>);
  await db.collection('paymentaccounts').updateOne({ campus: 'Give K' }, { $unset: { fund: 1 } });
  assert.equal(await lib.account.accountOf('Give K'), null);
  await migration.up(db);
  await migration.up(db);
  assert.equal((await lib.account.accountOf('Give K'))!.keyId, 'rzp_test_abc12345');
  await migration.down(db);
  assert.equal(await lib.account.accountOf('Give K'), null);
  await migration.up(db);
  void staff;
});
