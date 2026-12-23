/** Events: places, the waiting list, giving tickets back, the door, photos, and who can run what. */
import assert from 'node:assert/strict';
import { isolatedDatabase, it } from '@campus/core/testing/db';
import { helpers, load, status, type Lib } from './support';

let lib: Lib;
isolatedDatabase('alumni-events', async () => { lib = await load(); });
const { alum, drain, provider, sellingCollege, publish, pay, eventInput, FREE, HOUR } = helpers(() => lib);
const eventDoc = async (id: string) => (await lib.eventModels.AlumniEvent.findById(id).lean())!;
const mine = async (user: string) => (await lib.eventModels.EventBooking.findOne({ user }).sort({ createdAt: -1 }).lean())!;
const page = { page: 1, limit: 50 };

it('forty people after ten places get ten between them, and nobody gets two', async () => {
  const { run } = await sellingCollege('Ev A');
  const event = await publish(run, { ticketTypes: FREE, capacity: 10 });
  const people = await Promise.all(Array.from({ length: 20 }, () => alum('Ev A', 2015)));
  const results = await Promise.allSettled(people.flatMap((person) => [1, 2].map(() => lib.booking.book(person, event.id, event.party()))));
  assert.equal(results.filter((result) => result.status === 'fulfilled').length, 10);
  const { taken, ticketTypes } = await eventDoc(event.id);
  assert.deepEqual([taken, ticketTypes[0].taken], [10, 10]);
  const bookings = await lib.eventModels.EventBooking.find({ event: event.id, status: 'confirmed' }).lean();
  assert.equal(new Set(bookings.map((booking) => String(booking.user))).size, 10);
});

it('one kind of ticket can run out before the others, and prices come from us', async () => {
  const { run } = await sellingCollege('Ev B');
  const event = await publish(run, { ticketTypes: [{ name: 'Early', who: 'alum', price: 10_000, memberPrice: 0, gstRate: 0, limit: 1 }, { name: 'Late', who: 'alum', price: 20_000, gstRate: 0, limit: 0 }], maxGuests: 0 });
  const [first, second, member] = [await alum('Ev B', 2015), await alum('Ev B', 2015), await alum('Ev B', 2015)];
  const early = event.party();
  await lib.booking.book(first, event.id, early);
  await assert.rejects(lib.booking.book(second, event.id, early), status(409));
  const view = await lib.reading.readEvent(second, event.id);
  assert.deepEqual(view.tickets.map((ticket) => ticket.gone), [true, false]);
  assert.equal((await lib.booking.book(second, event.id, { ...early, ticket: view.tickets[1].id })).status, 'held');
  await assert.rejects(lib.booking.book(member, event.id, { ...early, guests: [{ name: 'Someone', ticket: early.ticket }] }), status(422));
  await lib.booking.cancelBooking(first, String((await mine(first.actor.id))._id));
  await lib.dues.giveMembership(run.actor, { user: member.actor.id, kind: 'yearly', note: 'Paid by cheque' });
  // Nothing to pay at the member price, so no payment to make.
  assert.deepEqual(await lib.booking.book(member, event.id, early), { status: 'confirmed' });
});

it('when a place comes free it goes to whoever has waited longest and fits, and is theirs for a day', async () => {
  const { run } = await sellingCollege('Ev C');
  const event = await publish(run, { capacity: 2 });
  const [holder, pair, single] = [await alum('Ev C', 2015), await alum('Ev C', 2015), await alum('Ev C', 2015)];
  const { payment } = await lib.booking.book(holder, event.id, event.party());
  await pay(payment!);
  assert.equal((await lib.booking.book(pair, event.id, event.party(1, true))).status, 'waiting');
  // One place left: too few for the pair, enough for someone on their own.
  assert.equal((await lib.booking.book(single, event.id, event.party(0, true))).status, 'held');
  const before = provider.sentBack;
  assert.deepEqual(await lib.booking.cancelBooking(holder, String((await mine(holder.actor.id))._id)), { refunded: true });
  await drain();
  assert.equal(provider.sentBack - before, 118_000);
  assert.equal((await mine(pair.actor.id)).status, 'waiting');
  await lib.booking.cancelBooking(single, String((await mine(single.actor.id))._id));
  const offered = await mine(pair.actor.id);
  assert.deepEqual([offered.status, offered.offered], ['held', true]);
  assert.ok(offered.heldUntil!.getTime() > Date.now() + 23 * HOUR);
  assert.ok(await lib.Notice.exists({ user: pair.actor.id, title: /A place has come up/ }));
  // Nobody pays, so it moves on.
  assert.equal(await lib.booking.expireHolds(new Date(Date.now() + 25 * HOUR), { campus: 'Ev C' }), 1);
  assert.deepEqual([(await mine(pair.actor.id)).status, (await eventDoc(event.id)).taken], ['expired', 0]);
});

it('money that arrives after the places have gone buys them back if it can, and otherwise goes home', async () => {
  const { run } = await sellingCollege('Ev D');
  const event = await publish(run, { capacity: 1 });
  const [slow, quick] = [await alum('Ev D', 2015), await alum('Ev D', 2015)];
  const { payment } = await lib.booking.book(slow, event.id, event.party());
  const lapse = () => lib.booking.expireHolds(new Date(Date.now() + HOUR));
  // Paid just before it lapsed, and we had not heard: it is theirs, not expired.
  await lapse();
  assert.equal((await mine(slow.actor.id)).status, 'expired');
  await pay(payment!);
  assert.equal((await mine(slow.actor.id)).status, 'confirmed');

  const late = await publish(run, { capacity: 1 });
  const { payment: second } = await lib.booking.book(slow, late.id, late.party());
  await lapse();
  await pay((await lib.booking.book(quick, late.id, late.party())).payment!);
  const before = provider.sentBack;
  await pay(second!);
  await drain();
  assert.equal(provider.sentBack - before, 118_000);
  assert.deepEqual([(await mine(slow.actor.id)).status, (await eventDoc(late.id)).taken], ['expired', 1]);
  assert.equal(await lib.paymentModels.Invoice.countDocuments({ payment: second }), 0);
  assert.ok(await lib.Notice.exists({ user: slow.actor.id, title: /arrived too late/ }));
});

it('places are not let go while we cannot find out whether they were paid for', async () => {
  const { run } = await sellingCollege('Ev E');
  const event = await publish(run, { capacity: 1 });
  const buyer = await alum('Ev E', 2015);
  const { payment } = await lib.booking.book(buyer, event.id, event.party());
  provider.pay((await lib.paymentModels.Payment.findById(payment).lean())!.orderId!);
  provider.away = true;
  assert.equal(await lib.booking.expireHolds(new Date(Date.now() + HOUR)), 0);
  assert.equal((await mine(buyer.actor.id)).status, 'held');
  provider.away = false;
  assert.equal(await lib.booking.expireHolds(new Date(Date.now() + HOUR)), 0);
  assert.equal((await mine(buyer.actor.id)).status, 'confirmed');
});

it('places come free a day later if nobody can ever say, and money found after that goes home', async () => {
  const { run } = await sellingCollege('Ev E2');
  const event = await publish(run, { capacity: 1 });
  const [buyer, next] = [await alum('Ev E2', 2015), await alum('Ev E2', 2015)];
  const { payment } = await lib.booking.book(buyer, event.id, event.party());
  provider.away = true;
  assert.equal(await lib.booking.expireHolds(new Date(Date.now() + 26 * HOUR), { campus: 'Ev E2' }), 1);
  provider.away = false;
  assert.deepEqual([(await mine(buyer.actor.id)).status, (await eventDoc(event.id)).taken], ['expired', 0]);
  await pay((await lib.booking.book(next, event.id, event.party())).payment!);
  const before = provider.sentBack;
  await pay(payment!);
  await drain();
  assert.equal(provider.sentBack - before, 118_000);
});

it('calling an event off tells everyone and refunds everyone, including someone paying at that moment', async () => {
  const { run } = await sellingCollege('Ev F');
  const event = await publish(run, { refundUntil: null });
  const [paid, paying, waiting] = [await alum('Ev F', 2015), await alum('Ev F', 2015), await alum('Ev F', 2015)];
  await pay((await lib.booking.book(paid, event.id, event.party(2))).payment!);
  const { payment } = await lib.booking.book(paying, event.id, event.party());
  provider.pay((await lib.paymentModels.Payment.findById(payment).lean())!.orderId!);
  await lib.eventModels.AlumniEvent.updateOne({ _id: event.id }, { $set: { capacity: 4 } });
  await lib.booking.book(waiting, event.id, event.party(0, true));
  const before = provider.sentBack;
  await lib.manage.cancelEvent(run, event.id);
  await lib.manage.cancelEvent(run, event.id);
  await drain();
  await drain();
  assert.equal(provider.sentBack - before, 218_000 + 118_000);
  assert.equal(await lib.eventModels.EventBooking.countDocuments({ event: event.id, live: true }), 0);
  assert.equal(await lib.Notice.countDocuments({ user: paid.actor.id, title: /not going ahead/ }), 1);
  assert.equal(await lib.Audit.countDocuments({ campus: 'Ev F', action: 'event.cancelled' }), 1);
  await assert.rejects(lib.booking.book(waiting, event.id, event.party()), status(404));
  // Those who had booked can still see what became of it.
  assert.equal((await lib.reading.readEvent(paid, event.id)).cancelled, true);
});

it('people see events for the groups they are in, and joining details only with a ticket', async () => {
  const { run } = await sellingCollege('Ev G');
  await sellingCollege('Ev H');
  const event = await publish(run, { audiences: ['batch:2015'], ticketTypes: FREE, link: 'https://meet.example.com/secret' });
  const [invited, other, elsewhere] = [await alum('Ev G', 2015), await alum('Ev G', 2016), await alum('Ev H', 2015)];
  const seen = async (as: typeof invited) => (await lib.reading.listEvents(as, { ...page, when: 'ahead' })).events.map((each) => each.id);
  assert.deepEqual([await seen(invited), await seen(other), await seen(elsewhere)], [[event.id], [], []]);
  for (const as of [other, elsewhere]) {
    await assert.rejects(lib.reading.readEvent(as, event.id), status(404));
    await assert.rejects(lib.booking.book(as, event.id, event.party()), status(404));
    await assert.rejects(lib.photos.listPhotos(as, event.id), status(404));
  }
  const before = await lib.reading.readEvent(invited, event.id);
  assert.deepEqual([before.link, before.online], ['', true]);
  await lib.booking.book(invited, event.id, event.party());
  assert.equal((await lib.reading.readEvent(invited, event.id)).link, 'https://meet.example.com/secret');
});

it('a chapter lead runs their own chapter’s free events, and cannot find anything else', async () => {
  const { run, staff } = await sellingCollege('Ev I');
  const { run: abroad } = await sellingCollege('Ev J');
  const [pune, delhi] = await Promise.all(['Pune', 'Delhi'].map((name) => lib.chapters.createChapter(staff, { name, kind: 'city', about: '' })));
  const [lead, plain] = [await alum('Ev I', 2015), await alum('Ev I', 2015)];
  await assert.rejects(lib.organiser.organiserOf(lead.actor), status(403));
  await lib.chapters.setLead(staff, pune.id, lead.actor.id, true);
  const organiser = await lib.organiser.organiserOf(lead.actor);
  assert.deepEqual(organiser.chapters, [pune.id]);
  await assert.rejects(lib.organiser.organiserOf(plain.actor), status(403));

  const own = { chapter: pune.id, audiences: [`chapter:${pune.id}`], ticketTypes: FREE };
  const input = eventInput(own);
  const { id } = await publish(organiser, own);
  for (const wrong of [{ ...own, chapter: delhi.id }, { ...own, chapter: null }, { ...own, audiences: ['college'] }, { ...own, audiences: [`chapter:${delhi.id}`] }, { ...own, ticketTypes: eventInput().ticketTypes }]) {
    await assert.rejects(lib.manage.createEvent(organiser, eventInput(wrong)), status(403));
    await assert.rejects(lib.manage.updateEvent(organiser, id, eventInput(wrong)), status(403));
  }

  const theirs = (await lib.manage.createEvent(run, eventInput({ ...own, chapter: delhi.id, audiences: [`chapter:${delhi.id}`] }))).id;
  const colleges = (await publish(run, { ticketTypes: FREE })).id;
  const foreign = (await publish(abroad, { ticketTypes: FREE })).id;
  for (const other of [theirs, colleges, foreign]) {
    const tries = [
      lib.manage.readRun(organiser, other), lib.manage.listGuests(organiser, other, { ...page, status: 'confirmed' }), lib.manage.guestRows(organiser, other), lib.manage.updateEvent(organiser, other, input),
      lib.manage.publishEvent(organiser, other), lib.manage.cancelEvent(organiser, other), lib.manage.deleteDraft(organiser, other), lib.door.doorList(organiser, other), lib.door.recordDoor(organiser, other, { entries: [] }),
      lib.photos.hiddenPhotos(organiser, other), lib.manage.removeBooking(organiser, other, other),
    ];
    await Promise.all(tries.map((attempt) => assert.rejects(attempt, status(404))));
  }
  await assert.rejects(lib.chapters.describeChapter(organiser, delhi.id, 'Mine'), status(404));
  const all = await lib.manage.listRun(organiser, { ...page, when: 'ahead' });
  assert.ok(all.events.length >= 1 && all.events.every((event) => event.chapter === 'Pune'));
  assert.deepEqual((await lib.manage.listRun(organiser, { ...page, when: 'ahead', chapter: delhi.id })).events, []);
  assert.equal((await lib.manage.readRun(organiser, id)).money, null);

  // Someone who stops leading stops at once.
  await lib.chapters.setLead(staff, pune.id, lead.actor.id, false);
  await assert.rejects(lib.organiser.organiserOf(lead.actor), status(403));
});

it('two doors with no signal agree in the end, and the list is only there around the day', async () => {
  const { run } = await sellingCollege('Ev K');
  const event = await publish(run, { ticketTypes: FREE, startsAt: new Date(Date.now() + HOUR), endsAt: new Date(Date.now() + 5 * HOUR), closesAt: new Date(Date.now() + HOUR), refundUntil: null });
  const buyer = await alum('Ev K', 2015);
  await lib.booking.book(buyer, event.id, event.party(1));
  const tickets = await lib.reading.readTickets(buyer, event.id);
  const list = await lib.door.doorList(run, event.id);
  assert.equal(list.people.length, 2);
  assert.equal(JSON.stringify(list).includes(tickets.people[0].code), false, 'the list must not be a way to make tickets');
  assert.ok(list.people.some((person) => person.hash === lib.door.codeHash(tickets.people[0].code)));

  const [first, second] = list.people.map((person) => person.id);
  const minute = (n: number) => new Date(Date.now() - n * 60_000);
  await lib.door.recordDoor(run, event.id, { entries: [{ id: first, in: true, at: minute(5) }] });
  // The other door let them in a little earlier, then corrected a mistake about the guest, and sends it all twice.
  const other = { entries: [{ id: first, in: true, at: minute(9) }, { id: second, in: true, at: minute(4) }, { id: second, in: false, at: minute(3) }] };
  await lib.door.recordDoor(run, event.id, other);
  const after = await lib.door.recordDoor(run, event.id, other);
  const inAt = new Map(after.people.map((person) => [person.id, person.inAt]));
  assert.equal(inAt.get(first)!.getTime() > minute(6).getTime(), true);
  assert.equal(inAt.get(second), null);
  assert.equal((await lib.manage.readRun(run, event.id)).inside, 1);

  const far = await publish(run, { ticketTypes: FREE, startsAt: new Date(Date.now() + 200 * HOUR), endsAt: new Date(Date.now() + 201 * HOUR), refundUntil: null });
  await assert.rejects(lib.door.doorList(run, far.id), status(409));
  await assert.rejects(lib.door.doorList(run, event.id, new Date(Date.now() + 40 * HOUR)), status(409));
});

it('changes keep what has been sold, tell people who are going, and let more in when there is room', async () => {
  const { run } = await sellingCollege('Ev L');
  const event = await publish(run, { ticketTypes: FREE, capacity: 1 });
  const [going, waiting] = [await alum('Ev L', 2015), await alum('Ev L', 2015)];
  await lib.booking.book(going, event.id, event.party());
  await lib.booking.book(waiting, event.id, event.party(0, true));
  const view = await lib.manage.readRun(run, event.id);
  const types = view.ticketTypes.map(({ taken: _taken, ...type }) => { void _taken; return type; });
  const base = eventInput({ ticketTypes: types, capacity: 1 });
  await assert.rejects(lib.manage.updateEvent(run, event.id, { ...base, capacity: 0 }), status(422));
  await assert.rejects(lib.manage.updateEvent(run, event.id, { ...base, ticketTypes: FREE }), status(422));
  await lib.manage.updateEvent(run, event.id, { ...base, venue: 'New hall', capacity: 5 });
  await drain();
  assert.equal((await mine(waiting.actor.id)).status, 'confirmed');
  assert.ok(await lib.Notice.exists({ user: going.actor.id, title: /Change to/, body: /New hall/ }));
  assert.equal((await eventDoc(event.id)).ticketTypes[0].taken, 2);
  await assert.rejects(lib.manage.deleteDraft(run, event.id), status(409));
});

it('someone who leaves gives up their place and their name, and the accounts stay as they were', async () => {
  const { run } = await sellingCollege('Ev M');
  const event = await publish(run, { capacity: 2 });
  const [leaver, next] = [await alum('Ev M', 2015, { name: 'Leaving Person' }), await alum('Ev M', 2015)];
  const { payment } = await lib.booking.book(leaver, event.id, event.party(1));
  await pay(payment!);
  await lib.booking.book(next, event.id, event.party(0, true));
  const before = provider.sentBack;
  await lib.lifecycle.deleteAccount(leaver.actor.id);
  await drain();
  assert.equal(provider.sentBack - before, 168_000);
  assert.equal((await mine(next.actor.id)).status, 'held');
  const left = JSON.stringify(await lib.eventModels.EventBooking.find({ event: event.id }).lean());
  assert.equal(left.includes('Leaving Person') || left.includes(leaver.actor.id), false);
  const kept = (await lib.paymentModels.Payment.findById(payment).lean())!;
  assert.deepEqual([kept.payer, kept.payerName], [undefined, 'Leaving Person']);
});

it('reminders go once to each person coming tomorrow', async () => {
  const { run } = await sellingCollege('Ev N');
  const event = await publish(run, { ticketTypes: FREE, startsAt: new Date(Date.now() + 20 * HOUR), endsAt: new Date(Date.now() + 22 * HOUR), closesAt: new Date(Date.now() + 19 * HOUR), refundUntil: null });
  const buyer = await alum('Ev N', 2015);
  await lib.booking.book(buyer, event.id, event.party());
  const { runReminders, eventTomorrow } = lib.reminders;
  await runReminders(new Date(), [eventTomorrow]);
  await runReminders(new Date(), [eventTomorrow]);
  assert.equal(await lib.Notice.countDocuments({ user: buyer.actor.id, title: /^Tomorrow/ }), 1);
});
