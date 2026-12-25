/** Student depth, against a real database: the CV studio, group practice, flashcards, and figures that name nobody. */
import assert from 'node:assert/strict';
import { Types } from 'mongoose';
import type { Actor } from '@campus/core/api/handler';
import { isolatedDatabase, it } from '@campus/core/testing/db';
import { DEFAULT_FORMAT } from '@campus/core/cv/format';
import type { CvContent } from '@campus/core/cv/content';

const load = async () => ({
  User: (await import('@campus/core/models/User')).default,
  Institute: (await import('@campus/core/models/Institute')).default,
  Cv: (await import('@campus/core/models/Cv')).default,
  Referral: await import('@campus/core/models/Referral'),
  Practice: await import('@campus/core/models/Practice'),
  Flash: await import('@campus/core/models/Flashcard'),
  Snapshot: (await import('@campus/core/models/ReadinessSnapshot')).default,
  Application: (await import('@campus/core/models/Application')).default,
  Slot: (await import('@campus/core/models/InterviewSlot')).default,
  Notification: (await import('@campus/core/models/Notification')).default,
  Audit: (await import('@campus/core/models/AuditLog')).default,
  Post: (await import('@campus/core/models/Post')).default,
  Usage: (await import('@campus/core/models/UsageCounter')).default,
  ReminderLog: (await import('@campus/core/models/ReminderLog')).default,
  directory: await import('@campus/core/institutes/directory'),
  cv: await import('@campus/core/cv/service'),
  studio: await import('@/lib/cv/studio'),
  cvs: await import('@campus/core/referrals/cvs'),
  referrals: await import('@campus/core/referrals/service'),
  practice: await import('@campus/core/practice/service'),
  cards: await import('@campus/core/cards/service'),
  readiness: await import('@/lib/readiness/report'),
  report: await import('@/lib/report'),
  targets: await import('@/lib/moderation/targets'),
  lifecycle: await import('@campus/core/account/lifecycle'),
  reminders: await import('@campus/core/jobs/reminders'),
  practiceReminders: await import('@/lib/jobs/practice-reminders'),
});
let lib: Awaited<ReturnType<typeof load>>;
isolatedDatabase('prep', async () => { lib = await load(); });

const refuses = (code: number, about?: RegExp) => (error: { status?: number; message?: string }) => error.status === code && (!about || about.test(error.message ?? ''));
let seq = 0;
async function person(campus: string, role: Actor['role'] = 'student', year: 1 | 2 = 1): Promise<Actor> {
  seq += 1;
  const standing = { campus, batch: '2025-27', portal: 'management' as const, course: '', department: '', years: 2, year, senior: year === 2, role, ...(role === 'alumni' ? { alumniConfirmedAt: new Date() } : {}) };
  const user = await lib.User.create({ name: `Person ${seq}`, email: `prep${seq}@x.edu`, ...standing, memberships: [{ ...standing, joinedAt: new Date() }] });
  return { ...standing, id: String(user._id), name: user.name, email: user.email, canMentor: false, canModerate: false, canReadReport: role === 'placement_office', isAdmin: false, canPostReferrals: true, twoFactorEnabled: false, sid: 's' };
}
const people = async (campus: string, count: number) => { const all: Actor[] = []; for (let i = 0; i < count; i += 1) all.push(await person(campus)); return all; };
const told = (who: Actor) => lib.Notification.find({ user: who.id }).sort({ createdAt: -1 }).lean();

const contentFor = (who: Actor): CvContent => ({
  contact: { name: who.name, programme: '', phone: '1', email: who.email, place: '', link: '' },
  entries: [
    { id: 'job001', section: 'experience', title: 'Analyst', org: 'Tata Steel', when: '2024', result: '', bullets: [{ id: 'point1', text: 'Cut stock by 18%' }, { id: 'point2', text: 'Private to one version' }] },
    { id: 'edu001', section: 'education', title: 'B.Tech', org: 'NIT', when: '2022', result: '', bullets: [] },
  ],
});
const VERSION = { name: 'Consulting', track: 'consulting' as const, headline: '', leftOut: ['point2'] };

/* ───────────────────────── CV studio ───────────────────────── */

it('a CV is saved once and told many ways, and two tabs cannot overwrite each other', async () => {
  const [me, other] = await people('Cv', 2);
  assert.equal((await lib.cv.myCv(me)).content.contact.email, me.email);
  assert.equal(await lib.Cv.countDocuments({ user: me.id }), 0, 'looking stores nothing');
  await assert.rejects(lib.cv.addVersion(me, VERSION), refuses(409, /Write your CV first/));

  const saved = await lib.cv.saveContent(me, contentFor(me), 0);
  assert.deepEqual([saved.revision, saved.versions.map(({ name }) => name)], [1, ['General']]);
  await assert.rejects(lib.cv.saveContent(me, contentFor(me), 0), refuses(409), 'a second first save');
  const [one, two] = await Promise.allSettled([lib.cv.saveContent(me, contentFor(me), 1), lib.cv.saveContent(me, contentFor(me), 1)]);
  assert.equal([one, two].filter(({ status }) => status === 'fulfilled').length, 1);

  const { versions } = await lib.cv.addVersion(me, VERSION);
  const id = versions[1]._id;
  assert.deepEqual((await lib.cv.versionOf(me, id)).content.entries[0].bullets.map(({ text }) => text), ['Cut stock by 18%']);
  await assert.rejects(lib.cv.versionOf(other, id), refuses(404));
  await assert.rejects(lib.cv.changeVersion(other, id, VERSION), refuses(404));
  await assert.rejects(lib.cv.removeVersion(other, id), refuses(404));
  await lib.cv.removeVersion(me, id);
  await assert.rejects(lib.cv.removeVersion(me, versions[0]._id), refuses(409, /at least one/));
});

it('the placement office sets the format, for its own college, on the record', async () => {
  for (const key of ['Format A', 'Format B']) await lib.Institute.create({ key, name: key, slug: key.toLowerCase().replace(' ', '-') });
  lib.directory.institutes.forget();
  const office = await person('Format A', 'placement_office');
  await lib.cv.setFormat(office, { ...DEFAULT_FORMAT, pages: 2, sections: [{ id: 'experience', label: 'Industry' }] });
  assert.equal((await lib.cv.formatFor('Format A')).pages, 2);
  assert.deepEqual(await lib.cv.formatFor('Format B'), DEFAULT_FORMAT);
  assert.equal(await lib.Audit.countDocuments({ campus: 'Format A', action: 'college.cv_format' }), 1);
  const [student] = await people('Format A', 1);
  const { versions } = await lib.cv.saveContent(student, contentFor(student), 0);
  const review = await lib.studio.reviewVersion(student, versions[0]._id);
  assert.deepEqual([review.pages, review.allowed], [1, 2]);
  assert.ok(review.notes.some(({ text }) => /has no place for: Education/.test(text)));
});

it('a version goes with a referral as it was that day, and the copy goes when the request is over', async () => {
  const [alum, student, nosy] = [await person('Send', 'alumni'), await person('Send'), await person('Send')];
  const opening = async () => (await lib.referrals.postOpening(alum, lib.referrals.openingSchema.parse({ title: 'Analyst', company: 'Bain', track: 'consulting', description: 'Come and work with us, please do.', closesAt: new Date(Date.now() + 5 * 86_400_000).toISOString() }))).id;
  await lib.cv.saveContent(student, contentFor(student), 0);
  const version = (await lib.cv.addVersion(student, VERSION)).versions[1]._id;
  await assert.rejects(lib.studio.versionToSend(nosy, version), refuses(404));

  const cv = await lib.studio.versionToSend(student, version);
  const request = await lib.referrals.askForReferral(student, await opening(), { note: 'n', cv });
  const sent = await lib.cvs.readCv(alum, cv);
  assert.ok(sent.data.toString('latin1').startsWith('%PDF-'));
  assert.match(sent.name, /Consulting\.pdf$/);
  // It is not one of the three they may keep, and changing the CV does not change it.
  assert.deepEqual(await lib.cvs.myCvs(student.id), []);
  await lib.cv.saveContent(student, { ...contentFor(student), entries: [] }, 1);
  assert.deepEqual((await lib.cvs.readCv(alum, cv)).data, sent.data);
  await assert.rejects(lib.studio.versionToSend(student, version), refuses(422), 'an empty CV');
  await assert.rejects(lib.cvs.readCv(nosy, cv), refuses(404));

  await lib.referrals.moveRequest(alum, request.id, 'declined', '');
  assert.equal(await lib.Referral.CvFile.countDocuments({ user: student.id }), 0);
  assert.equal((await lib.Usage.findOne({ campus: 'Send', metric: 'storageMb' }).lean())?.used, 0, 'the college gets its space back');

  // An uploaded CV is the student's own, and stays.
  const uploaded = await lib.cvs.addCv(student, { name: 'x.pdf', data: Buffer.from('%PDF-1.4') });
  const second = await lib.referrals.askForReferral(student, await opening(), { note: 'n', cv: uploaded._id });
  await lib.referrals.moveRequest(student, second.id, 'withdrawn', '');
  assert.equal((await lib.cvs.myCvs(student.id)).length, 1);
});

/* ───────────────────────── Group practice ───────────────────────── */

const HOUR = 3_600_000;
const soon = () => new Date(Date.now() + 10 * 60_000);
const setUp = (host: Actor, over: Partial<Parameters<typeof lib.practice.createGroup>[1]> = {}) =>
  lib.practice.createGroup(host, { kind: 'gd', topic: { from: 'library', id: 'gd-remote' }, startsAt: soon(), minutes: 10, seats: 8, place: 'Room 3', ...over }).then(({ id }) => id);
const marks = (group: { toRate: string[] }, note = '') => ({ ratings: group.toRate.map((to) => ({ to, note, scores: { content: 4, clarity: 3, listening: 5, steering: 2 } })) });

it('four students complete a rated group discussion', async () => {
  const [host, b, c, d, late] = await people('Gd', 5);
  const id = await setUp(host);
  for (const who of [b, c, d, late]) await lib.practice.joinGroup(who, id);
  await assert.rejects(lib.practice.startGroup(host, id), refuses(409, /You need 3/));
  for (const who of [b, c]) await lib.practice.arrive(who, id);
  await assert.rejects(lib.practice.startGroup(b, id), refuses(403));
  await lib.practice.startGroup(host, id);
  await lib.practice.arrive(d, id);
  const began = Date.now();
  // The thinking is over, so it is too late to be marked.
  await assert.rejects(lib.practice.arrive(late, id, new Date(began + 3 * 60_000)), refuses(409, /without you/));

  const during = await lib.practice.groupPage(b, id, new Date(began + 3 * 60_000));
  assert.deepEqual([during.status, during.phase?.id, during.feedback], ['running', 'work', null]);
  await assert.rejects(lib.practice.rate(b, id, marks({ toRate: [host.id, c.id, d.id] }), new Date(began + 3 * 60_000)), refuses(409, /Finish first/));
  const after = new Date(began + 15 * 60_000);
  assert.equal((await lib.practice.groupPage(b, id, after)).status, 'rating');

  await assert.rejects(lib.practice.rate(b, id, marks({ toRate: [host.id, c.id] }), after), refuses(422), 'leaving someone out');
  await assert.rejects(lib.practice.rate(b, id, marks({ toRate: [host.id, c.id, late.id] }), after), refuses(422), 'someone who was not there');
  await assert.rejects(lib.practice.rate(late, id, marks({ toRate: [host.id] }), after), refuses(403));
  for (const who of [host, b, c]) await lib.practice.rate(who, id, marks(await lib.practice.groupPage(who, id, after), `from ${who.name}`), after);
  assert.equal((await lib.practice.groupPage(b, id, after)).feedback, null, 'nothing until everyone is done');
  const twice = await Promise.allSettled([1, 2].map(async () => lib.practice.rate(d, id, marks({ toRate: [host.id, b.id, c.id] }), after)));
  assert.equal(twice.filter(({ status }) => status === 'fulfilled').length, 1);

  const done = await lib.practice.groupPage(b, id, after);
  assert.equal(done.status, 'finished');
  assert.ok(done.feedback && !done.feedback.locked);
  assert.equal(done.feedback.from, 3);
  assert.deepEqual(done.feedback.scores.map(({ average }) => average), [4, 3, 5, 2]);
  // Nothing in what they get says who gave which mark, or who had finished when.
  assert.ok(!('rated' in (done.members[0] as object)));
  assert.ok(!('from' in (done.feedback.notes[0] as object)));
  assert.equal((await told(b))[0].title.startsWith('Your feedback is in'), true);
  assert.equal((await lib.practice.listGroups(b, after)).progress[0].count, 1);
  assert.equal((await lib.practice.groupPage(late, id, after)).feedback, null);
});

it('whoever does not mark the others does not see their own marks', async () => {
  const [host, b, c] = await people('Lazy', 3);
  const id = await setUp(host);
  for (const who of [b, c]) { await lib.practice.joinGroup(who, id); await lib.practice.arrive(who, id); }
  await lib.practice.startGroup(host, id);
  await lib.practice.endGroup(host, id);
  for (const who of [host, b]) await lib.practice.rate(who, id, marks(await lib.practice.groupPage(who, id)));
  const tomorrow = new Date(Date.now() + 25 * HOUR);
  assert.deepEqual((await lib.practice.groupPage(c, id, tomorrow)).feedback, { locked: true });
  assert.equal((await lib.practice.groupPage(b, id, tomorrow)).status, 'finished');
  await assert.rejects(lib.practice.rate(c, id, marks({ toRate: [host.id, b.id] }), tomorrow), refuses(409, /has passed/));
});

it('a case shows its answers to whoever runs it, and to the rest only afterwards', async () => {
  const [host, solver] = await people('Case', 2);
  const id = await setUp(host, { kind: 'case', topic: { from: 'surprise' }, minutes: 20, seats: 3 });
  await lib.practice.joinGroup(solver, id);
  assert.deepEqual([(await lib.practice.groupPage(solver, id)).title, (await lib.practice.groupPage(host, id)).surprise], ['', true]);
  await lib.practice.arrive(solver, id);
  await lib.practice.startGroup(host, id);
  const [theirs, answers] = [await lib.practice.groupPage(solver, id), await lib.practice.groupPage(host, id)];
  assert.ok(theirs.prompt && theirs.title && answers.notes);
  assert.equal(theirs.notes, null);
  await lib.practice.endGroup(host, id);
  assert.ok((await lib.practice.groupPage(solver, id)).notes);
  // Only the solver is marked, so only the host has anything to do.
  assert.deepEqual((await lib.practice.groupPage(solver, id)).toRate, []);
  const done = await lib.practice.rate(host, id, { ratings: [{ to: solver.id, note: '', scores: { structure: 3, numbers: 3, insight: 3, clarity: 3 } }] });
  assert.deepEqual(done, [solver.id]);
  const page = await lib.practice.groupPage(solver, id);
  assert.ok(page.status === 'finished' && page.feedback && !page.feedback.locked && page.feedback.from === 1);
});

it('the last place goes to one person, plans that change are announced, and another college sees nothing', async () => {
  const [host, ...rest] = await people('Seats', 7);
  const outsider = await person('Seats elsewhere');
  const id = await setUp(host, { seats: 4 });
  const joined = await Promise.allSettled(rest.map((who) => lib.practice.joinGroup(who, id)));
  assert.equal(joined.filter(({ status }) => status === 'fulfilled').length, 3);
  assert.equal((await lib.practice.groupPage(host, id)).taken, 4);
  const [inIt, notIn] = [rest[joined.findIndex(({ status }) => status === 'fulfilled')], rest[joined.findIndex(({ status }) => status === 'rejected')]];
  assert.equal((await lib.practice.groupPage(notIn, id)).place, null, 'where it is, is for people who joined');

  for (const act of [() => lib.practice.groupPage(outsider, id), () => lib.practice.joinGroup(outsider, id), () => lib.practice.arrive(outsider, id), () => lib.practice.rate(outsider, id, marks({ toRate: [host.id] }))]) await assert.rejects(act(), refuses(404));
  assert.deepEqual((await lib.practice.listGroups(outsider)).open, []);

  await lib.practice.arrive(inIt, id);
  await lib.practice.changeGroup(host, id, { startsAt: new Date(Date.now() + 26 * HOUR), place: 'Room 9' });
  assert.equal((await told(inIt))[0].kind, 'slot_rescheduled');
  assert.equal((await lib.practice.groupPage(inIt, id)).members.some((member) => member.here), false);
  await assert.rejects(lib.practice.arrive(inIt, id), refuses(409, /from/));
  await assert.rejects(lib.practice.leaveGroup(host, id), refuses(409, /Call it off/));
  await lib.practice.cancelGroup(host, id);
  assert.equal((await told(inIt))[0].kind, 'slot_cancelled');
  await assert.rejects(lib.practice.joinGroup(notIn, id), refuses(409));
});

it('people are reminded an hour before, once, and to give the marks others wait for', async () => {
  const [host, b, c] = await people('Remind', 3);
  const id = await setUp(host);
  for (const who of [b, c]) await lib.practice.joinGroup(who, id);
  const run = () => lib.reminders.runReminders(new Date(), lib.practiceReminders.PRACTICE_RULES);
  await run(); await run();
  assert.equal(await lib.Notification.countDocuments({ kind: 'session_reminder', entity: id }), 3);
  for (const who of [b, c]) await lib.practice.arrive(who, id);
  await lib.practice.startGroup(host, id);
  await lib.practice.endGroup(host, id);
  await lib.practice.rate(b, id, marks(await lib.practice.groupPage(b, id)));
  await run(); await run();
  assert.deepEqual((await lib.Notification.find({ title: 'How did they do?', entity: id }).lean()).map(({ user }) => String(user)).sort(), [host.id, c.id].sort());
});

/* ───────────────────────── Flashcards ───────────────────────── */

const DECK = { title: 'Mine', about: '', track: null, shared: false };

it('cards come back when they should, and nobody else sees how you are doing', async () => {
  const [me, friend] = await people('Cards', 2);
  const outsider = await person('Cards elsewhere');
  const { id } = await lib.cards.createDeck(me, { ...DECK, shared: true });
  await lib.cards.addCards(me, id, Array.from({ length: 20 }, (_, i) => ({ front: `Q${i}`, back: 'A' })));
  assert.deepEqual(await lib.cards.waiting(me), { due: 0, fresh: 15 }, 'a day’s share of new ones');
  const { cards } = await lib.cards.sitting(me, undefined);
  assert.equal(cards.length, 15);

  const now = new Date();
  assert.equal((await lib.cards.answer(me, cards[0]._id, 'again', now)).again, true);
  await Promise.all([1, 2].map(() => lib.cards.answer(me, cards[1]._id, 'good', now)));
  assert.equal((await lib.Flash.CardMemory.findOne({ user: me.id, card: cards[1]._id }).lean())?.reps, 1, 'a double tap counts once');
  assert.equal((await lib.cards.waiting(me, now)).fresh, 13);
  assert.equal((await lib.cards.waiting(me, new Date(now.getTime() + 11 * 60_000))).due, 1);
  assert.ok((await lib.cards.sitting(me, undefined, new Date(now.getTime() + 3 * 24 * HOUR))).cards.some((card) => card._id === cards[1]._id));

  assert.equal((await lib.cards.overview(friend)).library.length, 1);
  await lib.cards.followDeck(friend, id);
  const theirs = (await lib.cards.overview(friend)).decks[0];
  assert.deepEqual([theirs.fresh, theirs.known, theirs.own], [20, 0, false]);
  for (const act of [() => lib.cards.changeDeck(friend, id, DECK), () => lib.cards.addCards(friend, id, [{ front: 'x', back: 'y' }]), () => lib.cards.removeCard(friend, id, cards[0]._id), () => lib.cards.removeDeck(friend, id)]) await assert.rejects(act(), refuses(404));
  for (const act of [() => lib.cards.deckPage(outsider, id), () => lib.cards.followDeck(outsider, id), () => lib.cards.answer(outsider, cards[0]._id, 'good')]) await assert.rejects(act(), refuses(404));
  assert.deepEqual((await lib.cards.overview(outsider)).library, []);

  // Taken back, it leaves everyone else's list.
  await lib.cards.changeDeck(me, id, DECK);
  assert.deepEqual((await lib.cards.overview(friend)).decks, []);
  await assert.rejects(lib.cards.answer(friend, cards[0]._id, 'good'), refuses(404));
});

it('a deck holds only so many cards, however many are added at once', async () => {
  const [me] = await people('Full deck', 1);
  const { id } = await lib.cards.addStarter(me, 'finance-basics');
  assert.equal((await lib.cards.deckPage(me, id)).cards.length, 12);
  const hundred = Array.from({ length: 100 }, (_, i) => ({ front: `${i}`, back: 'b' }));
  const added = await Promise.allSettled([1, 2, 3, 4].map(() => lib.cards.addCards(me, id, hundred)));
  assert.equal(added.filter(({ status }) => status === 'fulfilled').length, 2);
  assert.equal((await lib.cards.deckPage(me, id)).cards.length, 212);
});

/* ───────────────────────── Readiness ───────────────────────── */

const seesNumbers = (report: unknown) => JSON.stringify(report);

it('staff see groups of five or more, never fewer, and the same figures all day', async () => {
  const campus = 'Ready';
  const four = await people(campus, 4);
  assert.equal((await lib.readiness.readinessFor(campus)).report, null, 'four people are too few to say anything about');
  const more = await people(campus, 16);
  for (let i = 0; i < 3; i += 1) await person(campus, 'mentor', 2);
  const all = [...four, ...more];
  for (const who of all.slice(0, 12)) await lib.cv.saveContent(who, contentFor(who), 0);
  await lib.cv.saveContent(all[12], contentFor(all[12]), 0);
  for (const company of ['a', 'b', 'c']) await lib.Application.create({ user: all[0].id, campus, company, companyKey: company, role: 'r', track: 'hr', stage: 'applied' });

  const { report } = await lib.readiness.readinessFor(campus);
  assert.ok(report);
  assert.equal(report.all.people, 23);
  // Three second-years are too few to stand alone, and with them the first-years would be the remainder.
  assert.deepEqual(report.byYear, []);
  // One person going for HR is not singled out either.
  assert.ok(!seesNumbers(report).includes('HR'));
  assert.equal(report.all.shares.targets, 'few');
  assert.equal(report.all.shares.cv, 55);

  await lib.cv.saveContent(all[13], contentFor(all[13]), 0);
  await lib.cv.saveContent(all[14], contentFor(all[14]), 0);
  assert.equal((await lib.readiness.readinessFor(campus)).report?.all.shares.cv, 55, 'it does not move because someone just did something');
  assert.equal((await lib.readiness.readinessFor(campus, new Date(Date.now() + 24 * HOUR))).report?.all.shares.cv, 65);
  assert.equal((await lib.readiness.readinessFor('Ready elsewhere')).report, null);

  assert.deepEqual((await lib.readiness.ownReadiness(all[0]))?.filter((step) => step.done).map(({ id }) => id), ['cv', 'targets']);
  assert.equal(await lib.readiness.ownReadiness({ ...all[0], role: 'placement_office' }), null);
});

it('one offer is not reported as one offer', async () => {
  const campus = 'Offers';
  const all = await people(campus, 6);
  for (const [i, who] of all.entries()) await lib.Application.create({ user: who.id, campus, company: 'x', companyKey: 'x', role: 'r', track: 'finance', stage: i === 0 ? 'offer' : 'applied' });
  const report = await lib.report.buildCampusReport(campus);
  assert.deepEqual(report.funnel.filter(({ count }) => count !== 0).map(({ stage, count }) => [stage, count]), [['applied', 5], ['offer', null]]);
  assert.equal(report.byTrack[0].offers, null);
  assert.match(lib.report.reportToCsv(report), /Applications — offer","Under 5"/);
});

/* ───────────────────────── Moderation, leaving ───────────────────────── */

it('a report filed here cannot take down anything at another college', async () => {
  const [author] = await people('Mod B', 1);
  const post = await lib.Post.create({ author: author.id, campus: 'Mod B', content: 'Hello', category: 'general' });
  const { id: deck } = await lib.cards.createDeck(author, { ...DECK, shared: true });
  const practice = await setUp(author);
  const by = { hiddenAt: new Date(), hiddenBy: author.id, hiddenReason: 'x' };
  const report = (target: unknown, campus: string) => ({ target: new Types.ObjectId(String(target)), campus });
  const targets = [['post', post._id], ['deck', deck], ['practice', practice]] as const;
  for (const [type, target] of targets) {
    assert.equal(await lib.targets.REPORT_TARGETS[type].preview(report(target, 'Mod A')), null);
    await lib.targets.REPORT_TARGETS[type].hide?.(report(target, 'Mod A'), by);
    assert.equal((await lib.targets.REPORT_TARGETS[type].preview(report(target, 'Mod B')))?.available, true, type);
    await lib.targets.REPORT_TARGETS[type].hide?.(report(target, 'Mod B'), by);
    assert.equal((await lib.targets.REPORT_TARGETS[type].preview(report(target, 'Mod B')))?.available, false, type);
  }
});

it('someone who leaves takes all of it with them, and an export has it all', async () => {
  const [me, b, c] = await people('Leave', 3);
  await lib.cv.saveContent(me, contentFor(me), 0);
  const { id: deck } = await lib.cards.createDeck(me, { ...DECK, shared: true });
  await lib.cards.addCards(me, deck, [{ front: 'Q', back: 'A' }]);
  await lib.cards.followDeck(b, deck);
  await lib.cards.answer(b, (await lib.cards.sitting(b, deck)).cards[0]._id, 'good');
  const id = await setUp(b);
  for (const who of [me, c]) { await lib.practice.joinGroup(who, id); await lib.practice.arrive(who, id); }
  await lib.practice.startGroup(b, id);
  await lib.practice.endGroup(b, id);
  await lib.practice.rate(b, id, marks(await lib.practice.groupPage(b, id), 'Speak up'));
  await setUp(me);

  const taken = JSON.stringify(await lib.lifecycle.exportAccount(me.id));
  for (const value of ['Tata Steel', 'Speak up', '"front":"Q"']) assert.ok(taken.includes(value), value);
  const received = (await lib.lifecycle.exportAccount(me.id) as { practiceMarksReceived: object[] }).practiceMarksReceived[0];
  assert.ok(!('from' in received), 'who gave a mark is not theirs to know');

  await lib.lifecycle.deleteAccount(me.id);
  assert.deepEqual(await Promise.all([
    lib.Cv.countDocuments({ user: me.id }), lib.Flash.Deck.countDocuments({ _id: deck }), lib.Flash.Card.countDocuments({ deck }), lib.Flash.CardMemory.countDocuments({ deck }),
    lib.Practice.PracticeGroup.countDocuments({ 'members.user': me.id }), lib.Practice.PracticeRating.countDocuments({ $or: [{ from: me.id }, { to: me.id }] }),
  ]), [0, 0, 0, 0, 0, 0]);
  assert.equal((await lib.practice.groupPage(c, id)).members.length, 2);
});
