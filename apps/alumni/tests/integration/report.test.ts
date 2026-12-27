/** What the alumni office and the platform team are told: that it is right, and only ever about one college. */
import assert from 'node:assert/strict';
import { Types } from 'mongoose';
import { isolatedDatabase, it } from '@campus/core/testing/db';
import { helpers, load, type Lib } from './support';
import { allOf } from '@campus/core/batches';

let lib: Lib;
isolatedDatabase('alumni-report', async () => { lib = await load(); });
const { college, office, alum, publish, FREE, HOUR } = helpers(() => lib);

const DAY = 24 * HOUR;
const NOW = new Date();
const ago = (days: number) => new Date(NOW.getTime() - days * DAY);
const id = () => new Types.ObjectId();
const listed = (campus: string, rows: Array<Record<string, unknown>>) =>
  lib.Record.insertMany(rows.map((row, i) => ({ campus, name: `Listed ${i}`, gradYear: 2015, keys: [], source: 'import', ...row })));
/** Someone who joined, and came back on these days since. */
const joined = (campus: string, daysAgo: number, second?: number, last = second) =>
  lib.Profile.collection.insertOne({
    campus, user: id(), name: 'Someone', gradYear: 2015, joinedVia: 'link', createdAt: ago(daysAgo), updatedAt: ago(daysAgo),
    visits: { first: ago(daysAgo), ...(second === undefined ? {} : { second: ago(second) }), last: ago(last ?? daysAgo) },
  } as never);
const programme = (campus: string, asked: number, rest: Record<string, unknown>) =>
  lib.Programme.collection.insertOne({ campus, mentor: id(), student: id(), months: 1, message: 'x', goals: [], checkIns: [], createdAt: ago(asked), ...rest } as never);
const referral = (campus: string, asked: number, status: string, history: Array<[string, number]> = []) =>
  lib.Referral.collection.insertOne({ campus, opening: id(), author: id(), student: id(), note: 'x', status, createdAt: ago(asked), history: [{ status: 'asked', at: ago(asked) }, ...history.map(([to, days]) => ({ status: to, at: ago(days) }))] } as never);

it('reach counts addresses that work, not addresses that are there', async () => {
  const campus = await college('Report A');
  const other = await college('Report B');
  await listed(campus, [
    { email: 'ok@r.in' }, { email: 'in@r.in', claimedBy: id(), invitedAt: NOW }, { email: '' }, { email: 'wrong@r.in', disputedAt: NOW },
    { email: 'dead@r.in' }, { email: 'dead2@r.in', claimedBy: id(), gradYear: 2021 }, { email: 'stop@r.in', invitedAt: NOW },
  ]);
  await listed(other, [{ email: 'dead@r.in' }, { email: 'theirs@r.in', claimedBy: id() }]);
  await lib.mail.MailSuppression.create([
    { campus: '*', email: 'dead@r.in', reason: 'bounced' }, { campus, email: 'dead2@r.in', reason: 'not_theirs' },
    // They can be reached; they would rather not be.
    { campus, email: 'stop@r.in', reason: 'unsubscribed' }, { campus: other, email: 'ok@r.in', reason: 'not_theirs' },
  ]);
  const { reach, freshness } = await lib.report.officeReport(campus, 90);
  const { batches, months, joinedInPeriod, ...total } = reach;
  assert.deepEqual(total, { listed: 7, reachable: 3, invited: 2, joined: 2, reachableJoined: 1 });
  assert.deepEqual(batches.map(({ from, to, listed: on, joined: here }) => [from, to, on, here]), [[2020, 2024, 1, 1], [2015, 2019, 6, 1]]);
  assert.deepEqual([months.length, joinedInPeriod], [12, 0]);
  assert.deepEqual(freshness.email, { count: 6, of: 7 });
});

it('coming back is judged once someone has had their thirty days', async () => {
  const campus = await college('Report C');
  await joined(campus, 40, 35);
  await joined(campus, 40, 5);
  await joined(campus, 45);
  await joined(campus, 3, 1);
  await joined(campus, 2);
  await joined(await college('Report D'), 40, 39);
  const { members, reach } = await lib.report.officeReport(campus, 30);
  assert.deepEqual(members, { all: 5, active: 3, returned: { count: 1, of: 3 } });
  assert.equal(reach.months.reduce((sum, month) => sum + month.count, 0), 5);
  assert.equal(reach.joinedInPeriod, 2);
});

it('opening the app notes the day, once, and is not a change to the profile', async () => {
  const campus = await college('Report E');
  const member = await alum(campus, 2015);
  const read = async () => (await lib.Profile.findById(member.profile!._id).lean())!;
  const first = await read();
  assert.deepEqual(first.visits, { first: first.visits!.last, last: first.visits!.last });
  await lib.member.memberOf(member.actor);
  assert.deepEqual((await read()).updatedAt, first.updatedAt);
  // Staff who did not graduate from here are not counted as anyone coming back.
  await lib.member.memberOf(await office(campus));
  assert.equal((await lib.report.officeReport(campus, 30)).members.all, 1);
});

it('a yes and a no are both answers, and what is still in time or was taken back is not counted', async () => {
  const campus = await college('Report F');
  await programme(campus, 20, { status: 'ended', startedAt: ago(18), endedAt: ago(1) });
  await programme(campus, 20, { status: 'declined', endedAt: ago(5) });
  await programme(campus, 20, { status: 'requested' });
  await programme(campus, 20, { status: 'withdrawn', endedAt: ago(19) });
  await programme(campus, 20, { status: 'withdrawn', endedAt: ago(2) });
  await programme(campus, 2, { status: 'requested' });
  await referral(campus, 15, 'offer', [['accepted', 14], ['referred', 13], ['offer', 2]]);
  await referral(campus, 15, 'declined', [['declined', 10]]);
  await referral(campus, 15, 'asked');
  await referral(campus, 15, 'withdrawn', [['withdrawn', 14]]);
  await referral(await college('Report G'), 15, 'asked');
  const { help } = await lib.report.officeReport(campus, 30);
  assert.deepEqual(help.replied, { count: 3, of: 7 });
  assert.deepEqual([help.asked, help.overdue], [10, 2]);
});

it('events count the people who came, and the download says the same', async () => {
  const campus = await college('Report H');
  const staff = await office(campus);
  const { id: event, party } = await publish({ actor: staff, chapters: null }, { ticketTypes: FREE });
  const member = await alum(campus, 2015);
  await lib.booking.book(member, event, party(1));
  await lib.eventModels.AlumniEvent.updateOne({ _id: event }, { $set: { startsAt: ago(2), endsAt: ago(1.9) } });
  await lib.eventModels.EventBooking.updateOne({ event }, { $set: { 'people.0.inAt': ago(2) } });
  const report = await lib.report.officeReport(campus, 30);
  assert.deepEqual(report.events, { held: 1, ahead: 0, booked: 2, came: 1, alumni: 1 });
  const rows = lib.report.reportRows(report);
  assert.deepEqual(rows.find(([label]) => label === 'Checked in'), ['Checked in', 1]);
  assert.ok(!JSON.stringify([report, rows]).includes(member.actor.name), 'nobody is named');
});

it('an alum is reminded once about a student who is waiting', async () => {
  const campus = await college('Report I');
  const [mentor, student] = [id(), id()];
  await programme(campus, 4, { status: 'requested', mentor, student });
  await programme(campus, 1, { status: 'requested', mentor, student });
  await programme(campus, 40, { status: 'requested', mentor, student });
  await programme(campus, 4, { status: 'active', mentor, student });
  const mine = async () => (await allOf(lib.reminders.unanswered.collect(NOW))).filter(({ notification }) => String(notification.user) === String(mentor));
  assert.equal((await mine()).length, 1);
  await lib.reminders.runReminders(NOW, [lib.reminders.unanswered]);
  const again = await lib.reminders.runReminders(NOW, [lib.reminders.unanswered]);
  assert.equal(again.sent.unanswered, 0);
});

it('a pilot is measured from the day it began, against what was agreed', async () => {
  const campus = await college('Report J');
  await listed(campus, [{ email: 'a@j.in', claimedBy: id() }, { email: 'b@j.in' }]);
  await joined(campus, 100, 99);
  await joined(campus, 50);
  const pilot = { startedAt: ago(60), weeks: 8, goals: { joined: 50, returned: 25, answered: 60 } };
  const log = (actorRole: string, days: number, action = 'email.sent') => lib.Audit.collection.insertOne({ campus, actor: id(), actorRole, action, targetType: 'x', createdAt: ago(days) } as never);
  await Promise.all([log('operator', 40, 'college.updated'), log('operator', 1, 'college.pilot'), log('alumni_office', 2)]);
  // The first day is day 1, so sixty days on is the sixty-first.
  const { day, days, measures, alone } = await lib.report.pilotProgress(campus, pilot, NOW);
  assert.deepEqual([day, days], [61, 56]);
  assert.deepEqual(measures.map(({ count, of, verdict }) => [count, of, verdict]), [[1, 2, 'met'], [0, 1, 'not_yet'], [0, 0, 'too_early']]);
  assert.deepEqual(alone, { byPlatform: 0, byStaff: 1, verdict: 'met' });
  await log('operator', 3, 'member.invited');
  assert.equal((await lib.report.pilotProgress(campus, pilot, NOW)).alone.verdict, 'not_yet');
});
