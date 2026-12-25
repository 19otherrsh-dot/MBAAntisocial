/** Help between students and alumni, against a real database: limits, races, privacy, and calendars. */
import assert from 'node:assert/strict';
import { afterEach } from 'node:test';
import { Types } from 'mongoose';
import type { Actor } from '@campus/core/api/handler';
import type { CalendarProvider, Entry } from '@campus/core/calendars/provider';
import type { Interval } from '@campus/core/sessions/times';
import { isolatedDatabase, it } from '@campus/core/testing/db';

const load = async () => ({
  User: (await import('@campus/core/models/User')).default,
  Slot: (await import('@campus/core/models/InterviewSlot')).default,
  Institute: (await import('@campus/core/models/Institute')).default,
  Offer: await import('@campus/core/models/MentorOffer'),
  Programme: (await import('@campus/core/models/MentoringProgramme')).default,
  Referral: await import('@campus/core/models/Referral'),
  Calendar: await import('@campus/core/models/CalendarConnection'),
  Notification: (await import('@campus/core/models/Notification')).default,
  Audit: (await import('@campus/core/models/AuditLog')).default,
  Consent: (await import('@campus/core/models/ConsentRecord')).default,
  Ledger: (await import('@campus/core/models/LedgerEntry')).default,
  Job: (await import('@campus/core/models/BackgroundJob')).default,
  ReminderLog: (await import('@campus/core/models/ReminderLog')).default,
  Usage: (await import('@campus/core/models/UsageCounter')).default,
  directory: await import('@campus/core/institutes/directory'),
  offers: await import('@campus/core/mentoring/offers'),
  find: await import('@campus/core/mentoring/find'),
  booking: await import('@campus/core/mentoring/booking'),
  programmes: await import('@campus/core/mentoring/programmes'),
  referrals: await import('@campus/core/referrals/service'),
  cvs: await import('@campus/core/referrals/cvs'),
  help: await import('@campus/core/reputation/help'),
  list: await import('@campus/core/sessions/list'),
  core: await import('@campus/core/sessions/service'),
  registry: await import('@campus/core/calendars/registry'),
  connections: await import('@campus/core/calendars/connections'),
  jobs: await import('@/lib/jobs/handlers'),
  reminders: await import('@/lib/jobs/reminders'),
  lifecycle: await import('@campus/core/account/lifecycle'),
  sessions: (await import('@/lib/sessions')).sessions,
  blocks: await import('@campus/core/safety/blocks'),
  messaging: await import('@/lib/connections'),
  Message: (await import('@campus/core/models/Message')).default,
});
let lib: Awaited<ReturnType<typeof load>>;
isolatedDatabase('help', async () => { lib = await load(); });
afterEach(() => lib?.registry.useCalendarProviders(null));

const refuses = (code: number, about?: RegExp) => (error: { status?: number; message?: string }) => error.status === code && (!about || about.test(error.message ?? ''));
const PDF = Buffer.from('%PDF-1.4 a CV');
let seq = 0;

async function person(campus: string, role: Actor['role'], over: Record<string, unknown> = {}): Promise<Actor> {
  seq += 1;
  const standing = { campus, batch: role === 'alumni' ? '2013-15' : '2025-27', portal: 'management' as const, course: '', department: '', years: 2, year: 2, senior: true, role, ...(role === 'alumni' ? { alumniConfirmedAt: new Date() } : {}) };
  const user = await lib.User.create({
    name: `${role} ${seq}`, email: `help${seq}@x.edu`, password: 'password1234', ...standing, memberships: [{ ...standing, joinedAt: new Date() }], ...over,
  });
  return { ...standing, id: String(user._id), name: user.name, email: user.email, canMentor: false, canModerate: false, canReadReport: false, isAdmin: false, canPostReferrals: true, twoFactorEnabled: false, sid: 's' };
}
const always = [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, from: 0, to: 1440 }));
async function mentor(campus: string, over: Record<string, unknown> = {}) {
  const alum = await person(campus, 'alumni');
  await lib.offers.saveOffer(alum.id, campus, lib.offers.offerSchema.parse({
    active: true, formats: ['chat', 'programme'], headline: 'Product manager at Acme', about: '', tracks: ['product'], companies: ['Acme'], city: 'Pune',
    hours: always, timeZone: 'Asia/Kolkata', monthlyLimit: 2, meetingLink: '', email: true, ...over,
  }));
  return alum;
}
const chat = async (student: Actor, alum: Actor, skip = 0) => {
  const times = await lib.booking.availableTimes(student, alum.id, 'career_chat');
  return lib.booking.bookChat(student, { mentorId: alum.id, startAt: times[skip].at, note: 'How did you get into product?' });
};
/** As if the session had just finished. */
const finish = (id: string) => lib.Slot.updateOne({ _id: id }, { $set: { startAt: new Date(Date.now() - 3_600_000), endAt: new Date(Date.now() - 2_700_000) } });
const told = (user: Actor, app?: 'student' | 'alumni') => lib.Notification.find({ user: user.id, ...(app ? { app } : {}) }).sort({ createdAt: -1 }).lean();
const FULL = { scores: { usefulness: 5, candour: 5, preparedness: 4, courtesy: 5 }, comments: 'Clear and very useful.' };

it('a mentor at their limit gets no more requests, however many ask at once', async () => {
  const alum = await mentor('Limit');
  const students = await Promise.all(Array.from({ length: 8 }, () => person('Limit', 'student')));
  const times = await lib.booking.availableTimes(students[0], alum.id, 'career_chat');
  const results = await Promise.allSettled(students.map((student, i) => lib.booking.bookChat(student, { mentorId: alum.id, startAt: times[i].at, note: 'x'.repeat(12) })));
  assert.equal(results.filter((result) => result.status === 'fulfilled').length, 2);
  assert.ok(results.filter((result) => result.status === 'rejected').every((result) => refuses(409, /all the requests/)(result.reason)));
  assert.equal(await lib.Slot.countDocuments({ mentor: alum.id }), 2);
  // A programme is a request too.
  const goals = ['Get a product internship'];
  await assert.rejects(lib.programmes.requestProgramme(students[7], { mentorId: alum.id, message: 'm', goals, months: 3 }), refuses(409, /all the requests/));
  const { mentors } = await lib.find.findMentors(students[7], { page: 1 });
  assert.equal(mentors[0].open, false);
  assert.ok(mentors[0].opensAt! > new Date());
});

it('a student who cancels gives the place back; a mentor who cancels does not', async () => {
  const alum = await mentor('Back', { monthlyLimit: 1 });
  const [first, second] = await Promise.all([person('Back', 'student'), person('Back', 'student')]);
  const slot = await chat(first, alum);
  await assert.rejects(chat(second, alum), refuses(409));
  await lib.sessions.cancel(first.id, slot._id, '');
  // Gone, not put back up for grabs like a published slot would be.
  assert.equal((await lib.Slot.findById(slot._id).lean())?.status, 'cancelled');
  const again = await chat(second, alum);
  await lib.core.sessionService().cancel(alum.id, again._id, 'Travelling');
  await assert.rejects(chat(first, alum), refuses(409, /all the requests/));
  assert.match((await told(second))[0].body, /Travelling/);
});

it('asking, cancelling and asking again runs out', async () => {
  const alum = await mentor('Pester', { monthlyLimit: 30 });
  const student = await person('Pester', 'student');
  for (let i = 0; i < 3; i += 1) await lib.sessions.cancel(student.id, (await chat(student, alum))._id, '');
  await assert.rejects(chat(student, alum), refuses(409, /enough times/));
});

it('two students cannot have the same quarter of an hour', async () => {
  const alum = await mentor('Race', { monthlyLimit: 30 });
  const students = await Promise.all(Array.from({ length: 5 }, () => person('Race', 'student')));
  const [{ at }] = await lib.booking.availableTimes(students[0], alum.id, 'career_chat');
  const results = await Promise.allSettled(students.map((student) => lib.booking.bookChat(student, { mentorId: alum.id, startAt: at, note: 'x'.repeat(12) })));
  assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1);
  // The ones who lost out used up nothing.
  assert.equal((await lib.Offer.MentorMonth.findOne({ mentor: alum.id }).lean())?.used, 1);
  assert.ok(!(await lib.booking.availableTimes(students[1], alum.id, 'career_chat')).some((time) => +time.at === +at));
});

it('only times the mentor is free can be booked', async () => {
  const alum = await mentor('Times', { hours: [{ day: 3, from: 18 * 60, to: 19 * 60 }] });
  const student = await person('Times', 'student');
  const times = await lib.booking.availableTimes(student, alum.id, 'career_chat');
  assert.ok(times.length >= 8 && times.length <= 16);
  for (const startAt of [new Date(+times[0].at + 5 * 60_000), new Date(+times[0].at + 6 * 3_600_000), new Date(Date.now() + 60_000), new Date(+times[0].at + 60 * 86_400_000)]) {
    await assert.rejects(lib.booking.bookChat(student, { mentorId: alum.id, startAt, note: 'x'.repeat(12) }), refuses(409, /time/));
  }
});

it('a chat is over once its time is, and either side can then say how it went', async () => {
  const alum = await mentor('Over');
  const student = await person('Over', 'student');
  const slot = await chat(student, alum);
  await assert.rejects(lib.sessions.review(student.id, slot._id, FULL), refuses(409, /once the session is over/));
  await finish(slot._id);
  // The alum first, in their app, where there are no points.
  await lib.core.sessionService().review(alum.id, slot._id, FULL);
  assert.equal((await lib.Slot.findById(slot._id).lean())?.status, 'completed');
  assert.equal(await lib.Ledger.countDocuments({ user: student.id }), 0);
  await lib.sessions.review(student.id, slot._id, FULL);
  assert.deepEqual((await lib.Ledger.find({ user: student.id }).lean()).map((entry) => entry.action).sort(), ['feedback_given', 'mock_attended']);
  await assert.rejects(lib.sessions.review(student.id, slot._id, FULL), refuses(409, /already/));
  const [host, guest] = await Promise.all([lib.User.findById(alum.id).lean(), lib.User.findById(student.id).lean()]);
  assert.deepEqual([host?.sessionsHosted, guest?.sessionsAttended, host?.mentorRating?.count, guest?.menteeRating?.count], [1, 1, 1, 1]);
  await assert.rejects(lib.sessions.review((await person('Over', 'student')).id, slot._id, FULL), refuses(403));
  assert.equal((await lib.help.helpGivenBy('Over', [alum.id])).get(alum.id)?.counts.sessions, 1);
});

it('each side hears about it in their own app', async () => {
  const alum = await mentor('Apps');
  const student = await person('Apps', 'student');
  await chat(student, alum);
  assert.deepEqual((await told(alum)).map(({ app, href }) => [app, href]), [['alumni', '/help']]);
  assert.deepEqual((await told(student)).map(({ app, href }) => [app, href]), [['student', '/sessions?view=bookings']]);
});

it('another college finds nobody, and cannot book by id', async () => {
  const alum = await mentor('Here');
  const outsider = await person('There', 'student');
  assert.equal((await lib.find.findMentors(outsider, { page: 1 })).total, 0);
  await assert.rejects(lib.booking.availableTimes(outsider, alum.id, 'career_chat'), refuses(404));
  await assert.rejects(lib.booking.bookChat(outsider, { mentorId: alum.id, startAt: new Date(), note: 'x' }), refuses(404));
  await assert.rejects(lib.programmes.requestProgramme(outsider, { mentorId: alum.id, message: 'm', goals: ['g'], months: 1 }), refuses(404));
});

it('students see what the mentor wrote for them, and nothing else', async () => {
  const alum = await mentor('Private', { meetingLink: 'https://meet.example.com/my-room' });
  const student = await person('Private', 'student');
  const text = JSON.stringify(await lib.find.findMentors(student, { page: 1 }));
  assert.ok(text.includes('Product manager at Acme'));
  for (const secret of [alum.email, 'my-room', '"hours"', 'memberships', 'monthlyLimit']) assert.ok(!text.includes(secret), secret);
  // Off means gone, and both answers are on record.
  const { offer } = await lib.offers.ownOffer(alum.id, 'Private');
  await lib.offers.saveOffer(alum.id, 'Private', { ...offer, active: false });
  assert.equal((await lib.find.findMentors(student, { page: 1 })).total, 0);
  assert.deepEqual((await lib.Consent.find({ user: alum.id }).sort({ createdAt: 1 }).lean()).map(({ purpose, granted }) => [purpose, granted]), [['mentoring', true], ['mentoring', false]]);
});

it('someone suspended, or never confirmed, is not shown to students', async () => {
  const [suspended, unconfirmed] = [await mentor('Standing'), await mentor('Standing')];
  const student = await person('Standing', 'student');
  await lib.User.updateOne({ _id: suspended.id }, { $set: { 'memberships.0.suspendedAt': new Date() } });
  await lib.User.updateOne({ _id: unconfirmed.id }, { $unset: { 'memberships.0.alumniConfirmedAt': 1 } });
  assert.equal((await lib.find.findMentors(student, { page: 1 })).total, 0);
});

it('the best suited come first, with the reason', async () => {
  const [other, acme] = [await mentor('Rank', { tracks: ['hr'], companies: ['Globex'], city: '' }), await mentor('Rank')];
  const student = await person('Rank', 'student');
  const Application = (await import('@campus/core/models/Application')).default;
  await Application.create({ user: student.id, campus: 'Rank', company: 'ACME Pvt Ltd', role: 'PM', track: 'product' });
  const { mentors } = await lib.find.findMentors(student, { page: 1 });
  assert.deepEqual(mentors.map((card) => card._id), [acme.id, other.id]);
  assert.deepEqual(mentors[0].reasons, ['Works in product', 'Knows Acme']);
  assert.equal((await lib.find.findMentors(student, { page: 1, track: 'hr' })).total, 1);
  assert.equal((await lib.find.findMentors(student, { page: 1, q: '.*' })).total, 0);
});

it('a programme runs from asking to what each made of it', async () => {
  const alum = await mentor('Programme', { monthlyLimit: 5 });
  const [student, stranger] = [await person('Programme', 'student'), await person('Programme', 'student')];
  const ask = { mentorId: alum.id, message: 'Because of your path.', goals: ['Land a PM role'], months: 3 };
  const [won, lost] = await Promise.allSettled([lib.programmes.requestProgramme(student, ask), lib.programmes.requestProgramme(student, ask)]);
  assert.equal([won, lost].filter((result) => result.status === 'fulfilled').length, 1);
  const { id } = (won.status === 'fulfilled' ? won : (lost as PromiseFulfilledResult<{ id: string }>)).value;
  assert.equal((await lib.Offer.MentorMonth.findOne({ mentor: alum.id }).lean())?.used, 1);

  await assert.rejects(lib.programmes.moveProgramme(student, id, 'accept'), refuses(409));
  await assert.rejects(lib.programmes.programmePage(stranger, id), refuses(404));
  await assert.rejects(lib.programmes.checkIn(student, id, 'Too soon'), refuses(409));
  await lib.programmes.moveProgramme(alum, id, 'accept');
  await lib.programmes.addGoal(alum, id, 'Read one case a week');
  await lib.programmes.checkIn(student, id, 'Two interviews lined up.');
  await assert.rejects(lib.programmes.checkIn(alum, id, 'Not mine to write'), refuses(403));
  let page = (await lib.programmes.programmePage(alum, id)).programme;
  await lib.programmes.replyTo(alum, id, page.checkIns[0]._id, 'Good. Send me the briefs.');
  await assert.rejects(lib.programmes.replyTo(alum, id, page.checkIns[0]._id, 'Again'), refuses(409));
  await lib.programmes.setGoal(student, id, page.goals[0]._id, 'done');

  const [{ at }] = await lib.programmes.programmeTimes(student, id);
  await lib.programmes.meet(student, id, { startAt: at, note: '' });
  await assert.rejects(lib.programmes.meet(student, id, { startAt: new Date(+at + 86_400_000), note: '' }), refuses(409, /already/));
  // A meeting inside a programme uses up nothing.
  assert.equal((await lib.Offer.MentorMonth.findOne({ mentor: alum.id }).lean())?.used, 1);

  await assert.rejects(lib.programmes.reviewProgramme(student, id, { score: 5, comment: 'Too soon to say.' }), refuses(409));
  await lib.programmes.moveProgramme(student, id, 'finish');
  await lib.programmes.reviewProgramme(student, id, { score: 5, comment: 'It changed my plans.' });
  page = (await lib.programmes.programmePage(alum, id)).programme;
  assert.deepEqual([page.status, page.goals.length, page.checkIns[0].reply, page.theirReview?.score, page.myReview], ['ended', 2, 'Good. Send me the briefs.', 5, null]);
  assert.equal((await lib.help.helpGivenBy('Programme', [alum.id])).get(alum.id)?.counts.programmes, 1);
  // Free to go again.
  await lib.programmes.requestProgramme(student, ask);
});

const opening = { title: 'Associate PM', company: 'Acme', track: 'product' as const, description: 'We are hiring two people for payments.', closesAt: new Date(Date.now() + 10 * 86_400_000), limit: 2 };
const post = (alum: Actor, over = {}) => lib.referrals.postOpening(alum, lib.referrals.openingSchema.parse({ ...opening, ...over }));

it('a referral goes from opening to offer, and the CV is readable only while it matters', async () => {
  const [alum, nosy] = [await person('Refer', 'alumni'), await person('Refer', 'alumni')];
  const [student, other] = [await person('Refer', 'student'), await person('Refer', 'student')];
  const outsider = await person('Elsewhere', 'student');
  const { id } = await post(alum);
  const cv = await lib.cvs.addCv(student, { name: 'My CV.pdf', data: PDF });
  await assert.rejects(lib.cvs.readCv(alum, cv._id), refuses(404), 'before it is sent');
  await assert.rejects(lib.referrals.askForReferral(other, id, { note: 'n', cv: cv._id }), refuses(422), 'someone else’s CV');
  await assert.rejects(lib.referrals.askForReferral(outsider, id, { note: 'n', cv: (await lib.cvs.addCv(outsider, { name: 'x', data: PDF }))._id }), refuses(404));
  const [asked, twice] = await Promise.allSettled([lib.referrals.askForReferral(student, id, { note: 'n', cv: cv._id }), lib.referrals.askForReferral(student, id, { note: 'n', cv: cv._id })]);
  assert.equal([asked, twice].filter((result) => result.status === 'fulfilled').length, 1);
  assert.equal((await lib.Referral.ReferralOpening.findById(id).lean())?.asked, 1);

  const [mine] = await lib.referrals.myOpenings(alum);
  const request = mine.requests[0];
  assert.equal((await lib.cvs.readCv(alum, request.cv!._id)).data.toString(), PDF.toString());
  await assert.rejects(lib.cvs.readCv(nosy, cv._id), refuses(404));
  await assert.rejects(lib.cvs.readCv(other, cv._id), refuses(404));
  await assert.rejects(lib.referrals.moveRequest(nosy, request._id, 'accepted', ''), refuses(404));
  await assert.rejects(lib.referrals.moveRequest(student, request._id, 'accepted', ''), refuses(409));
  for (const status of ['accepted', 'referred'] as const) await lib.referrals.moveRequest(alum, request._id, status, '');
  assert.equal((await lib.help.helpGivenBy('Refer', [alum.id])).get(alum.id)?.counts.referrals, 1);
  await lib.referrals.moveRequest(student, request._id, 'offer', 'Thank you!');
  await assert.rejects(lib.cvs.readCv(alum, cv._id), refuses(404), 'after it is over');
  assert.equal((await lib.referrals.myOpenings(alum))[0].requests[0].cv, null);
  assert.deepEqual((await lib.referrals.myRequests(student))[0].history.map(({ status }) => status), ['asked', 'accepted', 'referred', 'offer']);
  assert.match((await told(alum, 'alumni'))[0].title, /offer came of it/);
  assert.equal((await lib.referrals.board(outsider, { page: 1 })).total, 0);
});

it('an opening takes only as many requests as it says', async () => {
  const alum = await person('Places', 'alumni');
  const { id } = await post(alum);
  const students = await Promise.all(Array.from({ length: 5 }, () => person('Places', 'student')));
  const files = await Promise.all(students.map((student) => lib.cvs.addCv(student, { name: 'cv', data: PDF })));
  const results = await Promise.allSettled(students.map((student, i) => lib.referrals.askForReferral(student, id, { note: 'n', cv: files[i]._id })));
  assert.equal(results.filter((result) => result.status === 'fulfilled').length, 2);
  const [full] = (await lib.referrals.board(students[0], { page: 1 })).openings;
  assert.equal(full.full, true);
  // Withdrawing before anyone has answered lets someone else in.
  const { requests: [first] } = (await lib.referrals.myOpenings(alum))[0];
  const student = students.find((entry) => entry.id === first.student._id)!;
  await lib.referrals.moveRequest(student, first._id, 'withdrawn', '');
  assert.equal((await lib.referrals.board(student, { page: 1 })).openings[0].full, false);
  await lib.referrals.closeOpening(alum, id);
  assert.equal((await lib.referrals.board(student, { page: 1 })).total, 0);
});

it('staff can take an opening down at their own college only, and it goes on the record', async () => {
  const alum = await person('Taken', 'alumni');
  const { id } = await post(alum);
  const [office, elsewhere] = [await person('Taken', 'alumni_office'), await person('Not taken', 'alumni_office')];
  assert.deepEqual((await lib.referrals.currentOpenings('Taken')).map(({ author }) => author), [alum.name]);
  assert.equal((await lib.referrals.currentOpenings('Not taken')).length, 0);
  await assert.rejects(lib.referrals.takeDownOpening(elsewhere, id), refuses(404));
  await assert.rejects(lib.referrals.closeOpening(office, id), refuses(404), 'closing is for whoever posted it');
  await lib.referrals.takeDownOpening(office, id);
  assert.equal((await lib.referrals.currentOpenings('Taken')).length, 0);
  assert.equal(await lib.Audit.countDocuments({ campus: 'Taken', action: 'content.hidden', 'target.id': id }), 1);
});

it('CVs are PDFs, few, and counted against the college’s storage', async () => {
  const student = await person('Files', 'student');
  await assert.rejects(lib.cvs.addCv(student, { name: 'cv.pdf', data: Buffer.from('<script>') }), refuses(422));
  await assert.rejects(lib.cvs.addCv(student, { name: 'cv.pdf', data: Buffer.concat([PDF, Buffer.alloc(2 * 1024 * 1024)]) }), refuses(422));
  const kept = [];
  for (let i = 0; i < 3; i += 1) kept.push(await lib.cvs.addCv(student, { name: 'cv.pdf', data: PDF }));
  await assert.rejects(lib.cvs.addCv(student, { name: 'cv.pdf', data: PDF }), refuses(409));
  const used = async () => (await lib.Usage.findOne({ campus: 'Files', metric: 'storageMb' }).lean())?.used ?? 0;
  assert.ok((await used()) > 0);
  for (const { _id } of kept) await lib.cvs.removeCv(student.id, _id);
  assert.ok(Math.abs(await used()) < 1e-9);
});

// ───────────── Calendars ─────────────

/** A calendar service that lives in memory, one calendar per refresh token. */
class FakeCalendar implements CalendarProvider {
  readonly id = 'google' as const;
  readonly label = 'Fake';
  readonly meetings = 'Fake Meet';
  events = new Map<string, Map<string, Entry>>();
  busyWith: Interval[] = [];
  down = false;
  revoked = new Set<string>();
  private of = (token: string) => this.events.get(token) ?? this.events.set(token, new Map()).get(token)!;
  consentUrl = () => '';
  exchange = async () => ({ accessToken: 'a' });
  refresh = async (token: string) => {
    if (this.down) throw new Error('unreachable');
    const { PermissionGone } = await import('@campus/core/calendars/provider');
    if (this.revoked.has(token)) throw new PermissionGone('gone');
    return { accessToken: token };
  };
  revoke = async (token: string) => void this.revoked.add(token);
  busy = async () => this.busyWith;
  create = async (token: string, entry: Entry) => {
    this.of(token).set(entry.key, entry);
    return { eventId: entry.key, joinUrl: entry.wantsMeeting ? 'https://meet.example.com/made-for-you' : '' };
  };
  update = async (token: string, id: string, entry: Entry) => {
    if (!this.of(token).has(id)) return null;
    this.of(token).set(id, entry);
    return { eventId: id, joinUrl: '' };
  };
  remove = async (token: string, id: string) => void this.of(token).delete(id);
  in = (person: Actor) => [...this.of(`token-${person.id}`).values()];
}
const connected = async (...people: Actor[]) => {
  const calendar = new FakeCalendar();
  lib.registry.useCalendarProviders([calendar]);
  for (const one of people) await lib.connections.connect(one.id, calendar, `token-${one.id}`);
  return calendar;
};
const sync = async () => {
  await lib.Job.updateMany({ status: 'queued' }, { $set: { runAt: new Date(0) } });
  await lib.jobs.drainJobs(20_000);
};

it('a booking lands in both calendars with one link, moves with it, and goes when it is cancelled', async () => {
  const alum = await mentor('Calendar', { monthlyLimit: 9 });
  const student = await person('Calendar', 'student');
  const calendar = await connected(alum, student);
  const slot = await chat(student, alum);
  await sync();
  await sync();
  assert.deepEqual([calendar.in(alum).length, calendar.in(student).length], [1, 1]);
  assert.equal((await lib.Slot.findById(slot._id).lean())?.meetingLink, 'https://meet.example.com/made-for-you');
  assert.equal(calendar.in(student)[0].location, 'https://meet.example.com/made-for-you');
  assert.ok(!calendar.in(student)[0].wantsMeeting, 'the guest never makes a second call');

  const startAt = new Date(+slot.startAt + 3 * 86_400_000);
  await lib.core.sessionService().reschedule(alum.id, slot._id, startAt, new Date(+startAt + 900_000));
  await sync();
  assert.deepEqual([...calendar.in(alum), ...calendar.in(student)].map((entry) => +entry.start), [+startAt, +startAt]);

  await lib.sessions.cancel(student.id, slot._id, '');
  await sync();
  assert.deepEqual([calendar.in(alum).length, calendar.in(student).length], [0, 0]);
});

it('what is in the mentor’s own calendar is not offered, and a broken calendar stops nothing', async () => {
  const alum = await mentor('Busy', { monthlyLimit: 9 });
  const student = await person('Busy', 'student');
  const calendar = await connected(alum);
  const [{ at }] = await lib.booking.availableTimes(student, alum.id, 'career_chat');
  calendar.busyWith = [{ start: at, end: new Date(+at + 3_600_000) }];
  assert.ok((await lib.booking.availableTimes(student, alum.id, 'career_chat'))[0].at >= new Date(+at + 3_600_000));
  await assert.rejects(lib.booking.bookChat(student, { mentorId: alum.id, startAt: at, note: 'x'.repeat(12) }), refuses(409));
  calendar.down = true;
  await lib.booking.bookChat(student, { mentorId: alum.id, startAt: at, note: 'x'.repeat(12) });
  await sync();
  assert.equal(calendar.in(alum).length, 0);
  // Tried again later, and it gets there.
  calendar.down = false;
  await sync();
  assert.equal(calendar.in(alum).length, 1);
});

it('a permission taken back is noticed once, and connecting again brings it up to date', async () => {
  const alum = await mentor('Revoked', { monthlyLimit: 9 });
  const student = await person('Revoked', 'student');
  const calendar = await connected(alum);
  calendar.revoked.add(`token-${alum.id}`);
  await chat(student, alum);
  await sync();
  assert.ok((await lib.Calendar.CalendarConnection.findOne({ user: alum.id }).lean())?.brokenAt);
  calendar.revoked.clear();
  await lib.connections.connect(alum.id, calendar, `token-${alum.id}`);
  await sync();
  assert.equal(calendar.in(alum).length, 1);
  // The key is unreadable in the database, and gone when they disconnect.
  const stored = await lib.Calendar.CalendarConnection.findOne({ user: alum.id }).select('+refreshToken').lean();
  assert.ok(!stored!.refreshToken.includes(alum.id));
  await lib.connections.disconnect(alum.id);
  assert.ok(calendar.revoked.has(`token-${alum.id}`));
  assert.equal(await lib.Calendar.CalendarConnection.countDocuments({ user: alum.id }), 0);
});

// ───────────── Reminders, export, leaving ─────────────

it('both sides are asked how it went, once, in their own app', async () => {
  const alum = await mentor('Nudge');
  const student = await person('Nudge', 'student');
  const slot = await chat(student, alum);
  await finish(slot._id);
  const { HELP_RULES } = await import('@/lib/jobs/help-reminders');
  await lib.reminders.runReminders(new Date(), HELP_RULES);
  await lib.reminders.runReminders(new Date(), HELP_RULES);
  const asked = await lib.Notification.find({ kind: 'feedback_requested', entity: slot._id }).lean();
  assert.deepEqual(asked.map(({ app }) => app).sort(), ['alumni', 'student']);
});

it('leaving takes everything, tells whoever was waiting, and an export has it all', async () => {
  const alum = await mentor('Leaving', { monthlyLimit: 9 });
  const student = await person('Leaving', 'student');
  const slot = await chat(student, alum);
  const { id: programme } = await lib.programmes.requestProgramme(student, { mentorId: alum.id, message: 'm', goals: ['g'], months: 1 });
  const { id } = await post(alum);
  const cv = await lib.cvs.addCv(student, { name: 'cv', data: PDF });
  await lib.referrals.askForReferral(student, id, { note: 'n', cv: cv._id });

  const data = JSON.parse(JSON.stringify(await lib.lifecycle.exportAccount(student.id)));
  assert.deepEqual([data.mentoringProgrammes.length, data.referralRequests.length, Buffer.from(data.cvs[0].base64, 'base64').toString()], [1, 1, PDF.toString()]);
  const calendar = await connected(alum);
  assert.ok(!JSON.stringify(await lib.lifecycle.exportAccount(alum.id)).includes('refreshToken'));
  await sync();
  assert.equal(calendar.in(alum).length, 1);

  await lib.lifecycle.deleteAccount(student.id);
  await sync();
  assert.equal(calendar.in(alum).length, 0, 'their calendar is cleared too');
  const one = new Types.ObjectId(student.id);
  assert.deepEqual(
    await Promise.all([lib.Slot.countDocuments({ bookedBy: one }), lib.Programme.countDocuments({ _id: programme }), lib.Referral.ReferralRequest.countDocuments({ student: one }), lib.Referral.CvFile.countDocuments({ user: one })]),
    [0, 0, 0, 0]
  );
  assert.equal(await lib.Notification.countDocuments({ user: alum.id, kind: 'slot_cancelled', entity: slot._id }), 1);
  await lib.lifecycle.deleteAccount(alum.id);
  assert.equal(await lib.Offer.default.countDocuments({ user: alum.id }), 0);
});

it('a block closes every way between two people, for both, and the one who is blocked cannot tell', async () => {
  const campus = 'Help Block College';
  const [student, bystander] = [await person(campus, 'student'), await person(campus, 'student')];
  const alum = await mentor(campus);
  const opened = await post(alum);
  const cv = await lib.cvs.addCv(student, { name: 'cv.pdf', data: PDF });
  const soon = new Date(Date.now() + 5 * 86_400_000);
  const slot = await lib.Slot.create({ mentor: alum.id, campus, startAt: soon, endAt: new Date(soon.getTime() + 1_800_000), sessionType: 'resume_review', status: 'available' });
  const sees = async (as: Actor) => [
    (await lib.find.findMentors(as, { page: 1 })).total,
    (await lib.referrals.board(as, { page: 1 })).openings.length,
    (await lib.list.listSessions(as, { page: 1, limit: 10, view: 'open' })).slots.length,
  ];
  assert.deepEqual(await sees(student), [1, 1, 1]);

  await lib.blocks.blockPerson(alum.id, student.id);
  await lib.blocks.blockPerson(alum.id, student.id);
  assert.deepEqual([await sees(student), await sees(bystander)], [[0, 0, 0], [1, 1, 1]]);
  // Word for word what they would hear if there were nothing there.
  await assert.rejects(chat(student, alum), refuses(404, /not taking requests/));
  await assert.rejects(lib.programmes.requestProgramme(student, { mentorId: alum.id, message: 'Please', goals: [], months: 3 }), refuses(404, /not taking requests/));
  await assert.rejects(lib.referrals.askForReferral(student, opened.id, { note: 'Please', cv: cv._id }), refuses(404, /has closed/));
  await assert.rejects(lib.sessions.book(student, String(slot._id), ''), refuses(404));
  assert.deepEqual([(await lib.blocks.blockedBy(alum.id)).map((entry) => entry.name), await lib.blocks.blockedBy(student.id)], [[student.name], []]);

  // Someone who has already written is stopped too. The people who run the college are not.
  await lib.Message.create({ sender: student.id, receiver: alum.id, content: 'Hello?' });
  assert.equal((await lib.messaging.checkConnection(alum.id, 'alumni', student.id)).allowed, false);
  const admin = await person(campus, 'admin');
  await lib.blocks.blockPerson(student.id, admin.id);
  assert.equal((await lib.messaging.checkConnection(admin.id, 'admin', student.id)).allowed, true);

  await assert.rejects(lib.blocks.blockPerson(alum.id, alum.id), refuses(400));
  await assert.rejects(lib.blocks.blockPerson(alum.id, (await person('Another Block College', 'student')).id), refuses(404));
  await lib.blocks.unblockPerson(alum.id, student.id);
  assert.deepEqual(await sees(student), [1, 1, 1]);

  // It goes with either account.
  await lib.blocks.blockPerson(alum.id, bystander.id);
  assert.deepEqual((await lib.lifecycle.exportAccount(alum.id) as { peopleBlocked: Array<{ name: string }> }).peopleBlocked.map((entry) => entry.name), [bystander.name]);
  assert.deepEqual((await lib.lifecycle.exportAccount(bystander.id) as { peopleBlocked: unknown[] }).peopleBlocked, [], 'being blocked is not theirs to be told');
  await lib.lifecycle.deleteAccount(bystander.id);
  assert.equal((await lib.blocks.apartFrom(alum.id)).length, 0);
});
