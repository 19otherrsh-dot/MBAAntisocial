/** Memberships and cards, and files sent straight to the file store. */
import assert from 'node:assert/strict';
import { isolatedDatabase, it } from '@campus/core/testing/db';
import type { FileRef, FileStore } from '@campus/core/uploads/store';
import { helpers, load, status, type Lib } from './support';

let lib: Lib;
isolatedDatabase('alumni-dues', async () => { lib = await load(); });
const { alum, drain, provider, sellingCollege, publish, pay, FREE, HOUR } = helpers(() => lib);
const YEAR = { name: 'Annual', kind: 'yearly', about: '', price: 100_000, gstRate: 18 } as const;
const codeIn = (url: string) => url.split('/verify/')[1];
const memberDoc = async (user: string) => (await lib.duesModels.DuesMember.findOne({ user }).lean())!;

it('a payment adds one year however often it is reported, and renewing early loses nothing', async () => {
  const { staff } = await sellingCollege('Du A');
  const plan = await lib.dues.createPlan(staff, YEAR);
  const buyer = await alum('Du A', 2015);
  const first = (await lib.dues.takePlan(buyer, plan.id)).payment!;
  assert.equal((await lib.dues.takePlan(buyer, plan.id)).payment, first, 'going back to the page carries on with the same payment');
  await pay(first);
  const { orderId } = (await lib.paymentModels.Payment.findById(first).lean())!;
  await lib.paymentModels.Payment.updateOne({ _id: first }, { $unset: { settledAt: 1 } });
  await Promise.all([1, 2, 3].map(() => lib.settle.settleReport('Du A', { orderId })));
  const once = await memberDoc(buyer.actor.id);
  assert.equal(once.terms.length, 1);
  await pay((await lib.dues.takePlan(buyer, plan.id)).payment!);
  const twice = await memberDoc(buyer.actor.id);
  assert.equal(twice.terms[1].from.getTime(), once.endsAt!.getTime());
  assert.equal(await lib.Notice.countDocuments({ user: buyer.actor.id, kind: 'membership' }), 2);
});

it('refunding a year takes it back, and a second lifetime payment goes home by itself', async () => {
  const { staff } = await sellingCollege('Du B');
  const [yearly, life] = [await lib.dues.createPlan(staff, YEAR), await lib.dues.createPlan(staff, { ...YEAR, name: 'Life', kind: 'lifetime', price: 1_000_000 })];
  const buyer = await alum('Du B', 2015);
  const first = (await lib.dues.takePlan(buyer, yearly.id)).payment!;
  const second = (await lib.dues.takePlan(buyer, life.id)).payment!;
  await pay(second);
  const before = provider.sentBack;
  await pay(first);
  await drain();
  assert.equal(provider.sentBack - before, 100_000);
  assert.equal((await memberDoc(buyer.actor.id)).terms.length, 1);
  await assert.rejects(lib.dues.takePlan(buyer, yearly.id), status(409));
  await lib.money.refundPayment(staff, second, { amount: 1_000_000, reason: 'Changed their mind', takeBack: true, once: 'press-one' });
  assert.equal((await lib.dues.myMembership(buyer)).member, null);
});

it('members get numbers of their own when many join at once', async () => {
  const { staff } = await sellingCollege('Du C');
  const plan = await lib.dues.createPlan(staff, { ...YEAR, price: 0, gstRate: 0 });
  const people = await Promise.all(Array.from({ length: 10 }, () => alum('Du C', 2015)));
  await Promise.all(people.map((person) => lib.dues.takePlan(person, plan.id)));
  const numbers = await lib.duesModels.DuesMember.find({ campus: 'Du C' }).distinct('n');
  assert.deepEqual(numbers.sort((a, b) => a - b), Array.from({ length: 10 }, (_, i) => i + 1));
});

it('a card says who and whether it is in date, until it is replaced, and nothing else', async () => {
  const { staff } = await sellingCollege('Du D');
  const holder = await alum('Du D', 2015, { name: 'Card Holder', phone: '9998887776', employer: 'Hushcorp' });
  await lib.dues.giveMembership(staff, { user: holder.actor.id, kind: 'yearly', note: 'Paid by cheque' });
  const code = codeIn((await lib.dues.myMembership(holder)).member!.cardUrl);
  const shown = (await lib.dues.verifyCard(code))!;
  assert.deepEqual([shown.name, shown.college, shown.current], ['Card Holder', 'Du D', true]);
  assert.equal(/9998887776|Hushcorp|@x\.edu/.test(JSON.stringify(shown)), false);
  assert.equal(await lib.dues.verifyCard(`${code.slice(0, -1)}${code.endsWith('A') ? 'B' : 'A'}`), null);
  await lib.duesModels.DuesMember.updateOne({ user: holder.actor.id }, { $set: { endsAt: new Date(Date.now() - HOUR) } });
  assert.equal((await lib.dues.verifyCard(code))!.current, false);
  await lib.dues.replaceCard('Du D', holder.actor.id);
  assert.equal(await lib.dues.verifyCard(code), null);
});

it('the office gives and takes back memberships at its own college only', async () => {
  const { staff } = await sellingCollege('Du E');
  const other = await sellingCollege('Du F');
  const person = await alum('Du E', 2015);
  await assert.rejects(lib.dues.giveMembership(other.staff, { user: person.actor.id, kind: 'lifetime', note: 'Honorary' }), status(404));
  await lib.dues.giveMembership(staff, { user: person.actor.id, kind: 'lifetime', note: 'Honorary' });
  const member = await memberDoc(person.actor.id);
  const list = (campus: string) => lib.dues.listMembers(campus, { page: 1, limit: 20 });
  assert.deepEqual([(await list('Du E')).members.length, (await list('Du F')).members.length], [1, 0]);
  await assert.rejects(lib.dues.takeBackTerm(other.staff, String(member._id), String(member.terms[0]._id)), status(404));
  await lib.dues.takeBackTerm(staff, String(member._id), String(member.terms[0]._id));
  assert.equal((await list('Du E')).members.length, 0);
});

it('people hear about a membership ending three times, once each', async () => {
  const { staff } = await sellingCollege('Du G');
  const person = await alum('Du G', 2015);
  await lib.dues.giveMembership(staff, { user: person.actor.id, kind: 'yearly', note: 'Paid by cheque' });
  const end = (await memberDoc(person.actor.id)).endsAt!.getTime();
  const { runReminders } = await import('@campus/core/jobs/reminders');
  const { membershipEnding } = await import('@campus/core/dues/reminders');
  for (const day of [60, 29, 28, 10, 5, 1, -1, -2, -20]) await runReminders(new Date(end - day * 24 * HOUR), [membershipEnding]);
  assert.equal(await lib.Notice.countDocuments({ user: person.actor.id, title: /Your membership (ends|has ended)/ }), 3);
});

/** A file store in memory. */
class FakeStore implements FileStore {
  readonly files = new Map<string, { bytes: number; format: string; width: number; height: number }>();
  permit = ({ key }: FileRef) => ({ url: 'https://files.example.com', fields: { public_id: key } });
  inspect = async ({ key }: FileRef) => this.files.get(key) ?? null;
  remove = async ({ key }: FileRef) => void this.files.delete(key);
  link = ({ key }: FileRef, width?: number) => `https://files.example.com/${key}?w=${width}`;
}
const MB = 1_048_576;

it('a file counts only once we have seen it, and as what it really is', async () => {
  const { staff } = await sellingCollege('Du H');
  const store = new FakeStore();
  lib.store.useFileStore(store);
  const { default: UsageCounter } = await import('@campus/core/models/UsageCounter');
  const used = async () => Math.round(((await UsageCounter.findOne({ campus: 'Du H', metric: 'storageMb' }).lean())?.used ?? 0) * 100) / 100;
  const begin = (bytes = 4 * MB, by = staff) => lib.uploads.beginUpload(by, { kind: 'photo', name: 'party.jpg', bytes });

  await assert.rejects(begin(16 * MB), status(422));
  const permit = await begin();
  assert.equal(await used(), 4);
  await assert.rejects(lib.uploads.finishUpload(staff, permit.id), status(409));
  store.files.set(permit.fields.public_id, { bytes: MB, format: 'jpg', width: 100, height: 80 });
  await assert.rejects(lib.uploads.finishUpload({ id: '0'.repeat(24) }, permit.id), status(404));
  await assert.rejects(lib.uploads.claimUpload(staff, permit.id, 'photo'), status(404));
  await Promise.all([lib.uploads.finishUpload(staff, permit.id), lib.uploads.finishUpload(staff, permit.id)]);
  assert.equal(await used(), 1);
  await assert.rejects(lib.uploads.claimUpload(staff, permit.id, 'document'), status(404));
  await lib.uploads.claimUpload(staff, permit.id, 'photo');
  await assert.rejects(lib.uploads.claimUpload(staff, permit.id, 'photo'), status(404));

  // Bigger than it said, and not a picture at all.
  const liar = await begin(10);
  store.files.set(liar.fields.public_id, { bytes: 40 * MB, format: 'jpg', width: 0, height: 0 });
  await assert.rejects(lib.uploads.finishUpload(staff, liar.id), status(422));
  assert.equal(store.files.size, 1);
  assert.equal(await used(), 1);

  await begin();
  assert.equal(await lib.uploads.sweepUploads(new Date(Date.now() + 25 * HOUR)), 1);
  assert.equal(await used(), 1);
  assert.equal(store.files.size, 1);
});

it('photos come from people who were there, come down when someone in one asks, and go with whoever took them', async () => {
  const { run } = await sellingCollege('Du I');
  const store = new FakeStore();
  lib.store.useFileStore(store);
  const event = await publish(run, { ticketTypes: FREE });
  const [there, absent] = [await alum('Du I', 2015), await alum('Du I', 2015)];
  await lib.booking.book(there, event.id, event.party());
  const upload = async (as = there) => {
    const permit = await lib.uploads.beginUpload(as.actor, { kind: 'photo', name: 'a.jpg', bytes: MB });
    store.files.set(permit.fields.public_id, { bytes: MB, format: 'jpg', width: 100, height: 80 });
    await lib.uploads.finishUpload(as.actor, permit.id);
    return permit.id;
  };
  const photo = await upload();
  await assert.rejects(lib.photos.addPhoto(there, event.id, photo), status(403));
  await lib.eventModels.AlumniEvent.updateOne({ _id: event.id }, { $set: { startsAt: new Date(Date.now() - HOUR) } });
  await assert.rejects(lib.photos.addPhoto(absent, event.id, await upload(absent)), status(403));
  await lib.photos.addPhoto(there, event.id, photo);
  const seen = async () => (await lib.photos.listPhotos(absent, event.id)).photos;
  assert.equal((await seen()).length, 1);
  await assert.rejects(lib.photos.removeOwnPhoto(absent, event.id, (await seen())[0].id), status(404));
  await lib.photos.askToRemove(absent, event.id, (await seen())[0].id);
  assert.equal((await seen()).length, 0);
  const [hidden] = await lib.photos.hiddenPhotos(run, event.id);
  await lib.photos.decidePhoto(run, event.id, hidden.id, true);
  assert.equal((await seen()).length, 1);
  await lib.lifecycle.deleteAccount(there.actor.id);
  assert.equal((await seen()).length, 0);
  assert.equal(await lib.Upload.countDocuments({ user: there.actor.id }), 0);
});
