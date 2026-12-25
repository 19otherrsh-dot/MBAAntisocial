/**
 * Company pages, placement season, AI limits, push devices, and alumni
 * confirmation, against a real MongoDB. Each test uses its own campus.
 */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import mongoose, { Types } from 'mongoose';
import { it, isolatedDatabase } from '@campus/core/testing/db';
import type { Actor } from '@campus/core/api/handler';
import type { UserRole } from '@campus/core/constants';

const require = createRequire(import.meta.url);

const modules = async () => ({
  User: (await import('@campus/core/models/User')).default,
  Application: (await import('@campus/core/models/Application')).default,
  InterviewQuestion: (await import('@campus/core/models/InterviewQuestion')).default,
  InterviewSlot: (await import('@campus/core/models/InterviewSlot')).default,
  Offer: (await import('@campus/core/models/Offer')).default,
  Contact: (await import('@campus/core/models/Contact')).default,
  Notification: (await import('@campus/core/models/Notification')).default,
  AuditLog: (await import('@campus/core/models/AuditLog')).default,
  AiUsage: (await import('@campus/core/models/AiUsage')).default,
  AiQuotaCounter: (await import('@campus/core/models/AiQuotaCounter')).default,
  PushSubscription: (await import('@campus/core/models/PushSubscription')).default,
  hub: await import('@/lib/companies/hub'),
  directory: await import('@/lib/companies/directory'),
  overview: await import('@/lib/season/overview'),
  manage: await import('@/lib/season/manage'),
  store: await import('@campus/core/ai-usage/store'),
  report: await import('@campus/core/ai-usage/report'),
  reminders: await import('@/lib/jobs/reminders'),
  subscriptions: await import('@campus/core/push/subscriptions'),
  sessions: await import('@campus/core/security/sessions'),
  people: await import('@campus/core/admin/people'),
  lifecycle: await import('@campus/core/account/lifecycle'),
  analytics: await import('@campus/core/analytics/track'),
});
let lib: Awaited<ReturnType<typeof modules>>;
isolatedDatabase('placement', async () => {
  lib = await modules();
});

const DAY = 86_400_000;
let seq = 0;

async function person(campus: string, role: UserRole = 'student', overrides: Record<string, unknown> = {}): Promise<Actor> {
  seq += 1;
  const user = await lib.User.create({
    name: `Person ${seq}`,
    email: `p${seq}@example.ac.in`,
    campus,
    batch: '2025-27',
    portal: 'management',
    year: 1,
    role,
    ...overrides,
  });
  const staff = role === 'admin' || role === 'placement_office';
  return {
    id: String(user._id), name: user.name, email: user.email, campus, batch: user.batch, portal: user.portal, course: '', department: '', years: 2, year: user.year, senior: user.senior, role,
    canMentor: role !== 'student', canModerate: role === 'admin', canReadReport: staff, isAdmin: role === 'admin',
    canPostReferrals: role === 'admin', twoFactorEnabled: false, sid: 's',
  };
}

const application = (user: Actor, company: string, extra: Record<string, unknown> = {}) =>
  lib.Application.create({ user: user.id, campus: user.campus, company, role: 'Associate', stage: 'applied', ...extra });
const question = (user: Actor, company: string) =>
  lib.InterviewQuestion.create({
    contributor: user.id, campus: user.campus, company, companyKey: 'bain', role: 'Associate', track: 'consulting',
    roundType: 'case', question: 'Size the market for umbrellas.', askedAt: new Date(),
  });
const offer = (campus: string, company: string, baseSalary = 3_412_345) =>
  lib.Offer.create({ campus, company, role: 'Associate', location: 'Mumbai', baseSalary, offerType: 'full_time', track: 'consulting' });

it('a company page gathers every source, whatever spelling each used', async () => {
  const me = await person('Hub A');
  const other = await person('Hub A');
  const host = await person('Hub A', 'mentor', {
    portal: 'management',
    year: 2,
    senior: true,
    mentorProfile: { acceptingBookings: true, offers: [], weeklyCapacity: 3, headline: 'Ex-Bain', companies: ['Bain & Co.'] },
  });
  await lib.InterviewSlot.create({
    mentor: host.id, campus: 'Hub A', startAt: new Date(Date.now() + DAY), endAt: new Date(Date.now() + DAY + 3_600_000),
    sessionType: 'mock_interview', status: 'available',
  });
  await question(other, 'Bain & Company');
  await offer('Hub A', 'BAIN');
  await application(me, 'Bain');
  await lib.Contact.create({ owner: me.id, campus: 'Hub A', name: 'Rhea', company: 'Bain and Company', role: 'Consultant' });

  const page = await lib.hub.companyHub(me, 'bain');
  assert.equal(page.name, 'Bain & Company');
  assert.equal(page.questions.total, 1);
  assert.equal(page.offers.total, 1);
  assert.equal(page.contacts.length, 1);
  assert.equal(page.mentors.length, 1);
  assert.equal(page.mentors[0].openSlots, 1);
  assert.equal(page.pipeline.length, 1);
});

it('a company page keeps private things private, and one campus out of another', async () => {
  const owner = await person('Hub B');
  const classmate = await person('Hub B');
  const outsider = await person('Hub C');
  await question(owner, 'Bain');
  await offer('Hub B', 'Bain');
  await application(owner, 'Bain');
  await lib.Contact.create({ owner: owner.id, campus: 'Hub B', name: 'Secret Contact', company: 'Bain', role: 'Partner' });

  const seen = await lib.hub.companyHub(classmate, 'bain');
  assert.equal(seen.pipeline.length, 0);
  assert.equal(seen.contacts.length, 0);
  const body = JSON.stringify(seen);
  assert.ok(!body.includes('Secret Contact'));
  assert.ok(!body.includes('3412345'), 'an offer is a band, never the figure');
  assert.equal(seen.offers.averageBase, null, 'no average from one report');
  assert.ok(!body.includes(owner.id), 'nothing says who logged it');

  await assert.rejects(lib.hub.companyHub(outsider, 'bain'), /Nobody on your campus/);
  assert.deepEqual(await lib.directory.companyDirectory(outsider), []);
  const [entry] = await lib.directory.companyDirectory(classmate);
  assert.deepEqual([entry.key, entry.questions, entry.offers, entry.contacts, entry.tracking], ['bain', 1, 1, 0, false]);
});

it('an offer average appears only once enough people have reported', async () => {
  const me = await person('Hub D');
  for (let i = 0; i < 4; i += 1) await offer('Hub D', 'Bain', 3_000_000);
  assert.equal((await lib.hub.companyHub(me, 'bain')).offers.averageBase, null);
  await offer('Hub D', 'Bain', 3_000_000);
  assert.equal((await lib.hub.companyHub(me, 'bain')).offers.averageBase, 3_000_000);
});

const visitInput = (company: string, startsAt: Date, audience: 'all' | 'first_years' | 'second_years' = 'all') => ({
  company, kind: 'talk' as const, startsAt, endsAt: null, venue: 'Hall 1', note: '', audience,
});

it('season: staff publish it, each year sees its own, and the plan follows the pipeline', async () => {
  const staff = await person('Season A', 'placement_office');
  const first = await person('Season A');
  const second = await person('Season A', 'mentor', { year: 2, senior: true });
  await lib.manage.saveSeason(staff, {
    name: 'Summers', startsAt: new Date(Date.now() + 5 * DAY), endsAt: new Date(Date.now() + 12 * DAY), audience: 'first_years',
  });
  await lib.manage.createVisit(staff, visitInput('Bain & Company', new Date(Date.now() + 2 * DAY)));
  await lib.manage.createVisit(staff, visitInput('ITC', new Date(Date.now() + 2 * DAY), 'second_years'));
  await application(first, 'Bain', {
    stage: 'in_process',
    rounds: [{ type: 'case', scheduledAt: new Date(Date.now() + 30 * 3_600_000) }],
  });

  const mine = await lib.overview.seasonOverview(first);
  assert.equal(mine.phase.state, 'countdown');
  assert.deepEqual(mine.visits.map((visit) => [visit.company, visit.tracking]), [['Bain & Company', true]]);
  assert.equal(mine.shortlists[0].nextRound?.type, 'case');
  assert.equal(mine.plan[0].id, 'round:bain:case');
  assert.equal(mine.canManage, false);

  const theirs = await lib.overview.seasonOverview(second);
  assert.equal(theirs.season, null);
  assert.equal(theirs.visits.length, 2);
  assert.equal(theirs.shortlists.length, 0);

  const actions = await lib.AuditLog.distinct('action', { campus: 'Season A' });
  assert.deepEqual(actions.sort(), ['season.saved', 'visit.created']);
});

it('visits: another campus cannot touch them, and only people tracking the company are told', async () => {
  const staff = await person('Season B', 'placement_office');
  const elsewhere = await person('Season C', 'placement_office');
  const tracking = await person('Season B');
  const finished = await person('Season B');
  const bystander = await person('Season B');
  await application(tracking, 'Bain');
  await application(finished, 'Bain', { stage: 'rejected' });

  const visit = await lib.manage.createVisit(staff, visitInput('Bain', new Date(Date.now() + 20 * 3_600_000)));
  const id = String(visit._id);
  await assert.rejects(lib.manage.cancelVisit(elsewhere, id), /not on your campus/);

  const told = async (user: Actor) => lib.Notification.countDocuments({ user: user.id, kind: 'company_visit' });
  await lib.reminders.runReminders();
  await lib.reminders.runReminders();
  assert.deepEqual([await told(tracking), await told(finished), await told(bystander)], [1, 0, 0], 'reminded once');

  await lib.manage.cancelVisit(staff, id);
  await lib.manage.cancelVisit(staff, id);
  assert.equal(await told(tracking), 2, 'told once that it is off');
  assert.equal(await told(bystander), 0);
});

it('AI quota: a burst of parallel requests cannot pass the limit', async () => {
  const store = new lib.store.MongoQuotaStore();
  const expiresAt = new Date(Date.now() + DAY);
  const taken = await Promise.all(Array.from({ length: 25 }, () => store.take('burst', 10, expiresAt)));
  assert.equal(taken.filter(Boolean).length, 10);
  await store.give('burst');
  assert.equal(await store.used('burst'), 9);
  assert.equal(await store.take('burst', 10, expiresAt), true);
  assert.equal(await store.take('none', 0, expiresAt), false);
  assert.equal(await lib.AiQuotaCounter.countDocuments({ key: 'burst' }), 1);
});

it('AI usage: the admin report adds up one campus and names nobody', async () => {
  const admin = await person('Usage A', 'admin');
  const [a, b, outsider] = [await person('Usage A'), await person('Usage A'), await person('Usage B')];
  const log = new lib.store.MongoUsageLog();
  const now = new Date();
  await Promise.all([log.call(a, 'interview', now), log.call(a, 'interview', now), log.call(b, 'roast', now), log.call(outsider, 'roast', now)]);
  await log.tokens(a, 'interview', now, { inputTokens: 100, outputTokens: 50 });

  const report = await lib.report.campusAiUsage(admin, now);
  assert.equal(report.people, 2);
  assert.deepEqual([report.inputTokens, report.outputTokens], [100, 50]);
  assert.deepEqual(report.features, [
    { feature: 'interview', calls: 2, people: 1 },
    { feature: 'debrief', calls: 0, people: 0 },
    { feature: 'roast', calls: 1, people: 1 },
    { feature: 'cv_advice', calls: 0, people: 0 },
  ]);
  assert.equal(report.months.at(-1)?.calls, 3);
  assert.ok(!JSON.stringify(report).includes(a.id));
});

const target = (name: string) => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${name}`, p256dh: 'k', auth: 'a' });

it('push: a device follows whoever signs in on it, and signing out everywhere silences it', async () => {
  const [a, b] = [await person('Push A'), await person('Push A')];
  await lib.subscriptions.saveSubscription(a.id, target('laptop'), 'Chrome on Windows');
  await lib.subscriptions.saveSubscription(b.id, target('laptop'), 'Chrome on Windows');
  const devices = new lib.subscriptions.MongoSubscriptionStore();
  assert.equal((await devices.forUser(a.id)).length, 0);
  assert.equal((await devices.forUser(b.id)).length, 1);

  await lib.subscriptions.removeOwnSubscription(a.id, target('laptop').endpoint);
  assert.equal((await devices.forUser(b.id)).length, 1, 'cannot switch off someone else’s device');

  await lib.sessions.revokeAllSessions(b.id);
  assert.equal((await devices.forUser(b.id)).length, 0);

  for (let i = 0; i < lib.subscriptions.MAX_DEVICES + 3; i += 1) {
    await lib.subscriptions.saveSubscription(a.id, target(`many-${i}`), '');
  }
  assert.equal((await devices.forUser(a.id)).length, lib.subscriptions.MAX_DEVICES);
});

it('alumni: a claim is not enough, an admin’s confirmation is, and it is recorded', async () => {
  const { canPostReferrals } = await import('@campus/core/alumni');
  const admin = await person('Alumni A', 'admin');
  const elsewhere = await person('Alumni B', 'admin');
  const claimed = await person('Alumni A', 'alumni');
  const student = await person('Alumni A');
  const load = async (id: string) => (await lib.User.findById(id).lean())!;

  assert.equal(canPostReferrals(await load(claimed.id)), false);
  await assert.rejects(lib.people.confirmAlumni(elsewhere, claimed.id, ''), /not on your campus/);
  await assert.rejects(lib.people.confirmAlumni(admin, student.id, ''), /alumni role/);
  await lib.people.confirmAlumni(admin, claimed.id, 'In the 2021 register');
  await lib.people.confirmAlumni(admin, claimed.id, 'again');
  assert.equal(canPostReferrals(await load(claimed.id)), true);
  assert.equal(await lib.AuditLog.countDocuments({ campus: 'Alumni A', action: 'alumni.confirmed' }), 1);

  await lib.people.changeRole(admin, student.id, 'alumni', '');
  assert.equal(canPostReferrals(await load(student.id)), true, 'an admin setting the role is a confirmation');
});

it('analytics: sends a code rather than a person, and nothing at all once they opt out', async () => {
  const user = await person('Analytics A');
  const sent: unknown[] = [];
  const sink = { send: async (event: unknown) => void sent.push(event) };
  await lib.analytics.deliver(sink, user.id, { name: 'onboarding_finished', props: {} });
  assert.equal(sent.length, 1);
  const body = JSON.stringify(sent[0]);
  for (const secret of [user.id, user.name, user.email]) assert.ok(!body.includes(secret), secret);

  await lib.User.updateOne({ _id: user.id }, { $set: { analyticsOptOut: true } });
  await lib.analytics.deliver(sink, user.id, { name: 'onboarding_finished', props: {} });
  assert.equal(sent.length, 1);
  const broken = { send: async () => Promise.reject(new Error('down')) };
  await lib.User.updateOne({ _id: user.id }, { $set: { analyticsOptOut: false } });
  await lib.analytics.deliver(broken, user.id, { name: 'onboarding_finished', props: {} });
});

it('an account’s AI use and devices are exported without secrets, and deleted with it', async () => {
  const user = await person('Leave A');
  await new lib.store.MongoUsageLog().call(user, 'roast', new Date());
  await lib.subscriptions.saveSubscription(user.id, target('mine'), 'Safari on iPhone');
  const copy = await lib.lifecycle.exportAccount(user.id);
  assert.equal(copy.aiUsage.length, 1);
  assert.equal(copy.notificationDevices[0].label, 'Safari on iPhone');
  assert.ok(!JSON.stringify(copy).includes('fcm.googleapis.com'));
  await lib.lifecycle.deleteAccount(user.id);
  assert.equal(await lib.AiUsage.countDocuments({ user: user.id }), 0);
  assert.equal(await lib.PushSubscription.countDocuments({ user: user.id }), 0);
});

it('migrations: old records get keys, a clash keeps both rows, and vouched alumni stay confirmed', async () => {
  const db = mongoose.connection.db!;
  const keys = require('../../../../migrations/20261223000100-company-keys.cjs');
  const alumni = require('../../../../migrations/20261223000200-alumni-confirmation.cjs');
  const user = new Types.ObjectId();
  await db.collection('applications').insertMany([
    { user, company: 'Bain', companyKey: 'bain', role: 'Migrated' },
    { user, company: 'Bain & Company', companyKey: 'bainand', role: 'Migrated' },
    { user, company: 'Boston Consulting Group', companyKey: 'bostonconsulting', role: 'Migrated' },
  ]);
  await db.collection('contacts').insertOne({ owner: user, company: 'Goldman Sachs', name: 'Old', role: 'VP' });
  await keys.up(db);
  await keys.up(db);
  const rows = await db.collection('applications').find({ user }).sort({ _id: 1 }).toArray();
  assert.deepEqual(rows.map((row) => row.companyKey), ['bain', 'bainand', 'bcg']);
  assert.equal((await db.collection('contacts').findOne({ owner: user }))?.companyKey, 'goldman');

  const [vouched, claimed] = [await person('Migrate A', 'alumni'), await person('Migrate A', 'alumni')];
  await db.collection('auditlogs').insertOne({
    action: 'role.changed', campus: 'Migrate A', actor: new Types.ObjectId(), targetId: vouched.id, detail: { to: 'alumni' }, createdAt: new Date(),
  });
  await alumni.up(db);
  assert.ok((await lib.User.findById(vouched.id).lean())?.alumniConfirmedAt);
  assert.equal((await lib.User.findById(claimed.id).lean())?.alumniConfirmedAt, undefined);
});
