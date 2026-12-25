/**
 * Behaviour that lives in the database: unique indexes, conditional updates,
 * and the campus scope on every query. Needs a throwaway MongoDB in
 * `TEST_MONGODB_URI` — the database is dropped before and after.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose, { Types } from 'mongoose';

const enabled = Boolean(process.env.TEST_MONGODB_URI);
const it = enabled ? test : test.skip;

// Loaded lazily so a skipped run never opens a connection.
let lib: {
  connectDB: typeof import('@campus/core/mongodb').default;
  User: typeof import('@campus/core/models/User').default;
  InterviewSlot: typeof import('@campus/core/models/InterviewSlot').default;
  Bounty: typeof import('@campus/core/models/Bounty').default;
  LedgerEntry: typeof import('@campus/core/models/LedgerEntry').default;
  gamification: typeof import('@/lib/gamification');
  scheduling: typeof import('@campus/core/sessions/rules');
  connections: typeof import('@/lib/connections');
};

before(async () => {
  if (!enabled) return;
  lib = {
    connectDB: (await import('@campus/core/mongodb')).default,
    User: (await import('@campus/core/models/User')).default,
    InterviewSlot: (await import('@campus/core/models/InterviewSlot')).default,
    Bounty: (await import('@campus/core/models/Bounty')).default,
    LedgerEntry: (await import('@campus/core/models/LedgerEntry')).default,
    gamification: await import('@/lib/gamification'),
    scheduling: await import('@campus/core/sessions/rules'),
    connections: await import('@/lib/connections'),
  };
  await lib.connectDB();
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((model) => model.syncIndexes()));
});

after(async () => {
  if (!enabled) return;
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

let seq = 0;
async function makeUser(overrides: Record<string, unknown> = {}) {
  seq += 1;
  return lib.User.create({
    name: `User ${seq}`,
    email: `user${seq}@iima.ac.in`,
    password: 'not-used-here-123',
    campus: 'IIM Ahmedabad',
    batch: '2025-27',
    year: 1,
    ...overrides,
  });
}

it('an award pays once per entity, however many times it is requested', async () => {
  const user = await makeUser();
  const entity = new Types.ObjectId();
  const results = await Promise.all(
    [0, 1, 2].map(() => lib.gamification.award(String(user._id), 'resource_shared', { entity }))
  );
  assert.equal(results.filter((result) => result.awarded).length, 1);
  const fresh = await lib.User.findById(user._id).lean();
  assert.equal(fresh?.karma, 30);
});

it('daily caps stop an action being farmed', async () => {
  const user = await makeUser();
  for (let i = 0; i < 5; i += 1) {
    await lib.gamification.award(String(user._id), 'post_created', { entity: new Types.ObjectId() });
  }
  const paid = await lib.LedgerEntry.countDocuments({ user: user._id, action: 'post_created' });
  assert.equal(paid, 3);
});

it('a streak milestone pays once, even when the streak passes it again', async () => {
  const user = await makeUser({ streak: 6, lastCheckInAt: new Date(Date.now() - 86_400_000) });
  const id = String(user._id);

  const first = await lib.gamification.recordCheckIn(id);
  assert.equal(first.milestone, 7);

  // Fall back to 6 and climb to 7 again: no second payout, no second banner.
  await lib.User.updateOne({ _id: user._id }, { streak: 6, lastCheckInAt: new Date(Date.now() - 86_400_000) });
  const again = await lib.gamification.recordCheckIn(id);
  assert.equal(again.streak, 7);
  assert.equal(again.milestone, undefined);
  assert.equal(await lib.LedgerEntry.countDocuments({ user: user._id, action: 'streak_milestone' }), 1);
});

it('a mentor’s weekly capacity is enforced', async () => {
  const mentor = await makeUser({ role: 'mentor', year: 2, senior: true, mentorProfile: { weeklyCapacity: 1 } });
  const mentee = await makeUser();
  const start = new Date(Date.now() + 3 * 86_400_000);
  await lib.InterviewSlot.create({
    mentor: mentor._id,
    campus: 'IIM Ahmedabad',
    startAt: start,
    endAt: new Date(start.getTime() + 3_600_000),
    sessionType: 'mock_interview',
    status: 'booked',
    bookedBy: mentee._id,
  });
  await assert.rejects(
    lib.scheduling.assertMentorCapacity(String(mentor._id), new Date(start.getTime() + 2 * 3_600_000)),
    /fully booked/
  );
  // A different week is unaffected.
  await lib.scheduling.assertMentorCapacity(String(mentor._id), new Date(start.getTime() + 8 * 86_400_000));
});

it('a split cannot be overfilled by simultaneous claims', async () => {
  const owner = await makeUser();
  const claimers = await Promise.all([0, 1, 2, 3, 4].map(() => makeUser()));
  const bounty = await lib.Bounty.create({
    campus: 'IIM Ahmedabad',
    owner: owner._id,
    title: 'Cab to the airport',
    totalCost: 1200,
    slotsRequired: 3,
    slotsFilled: [owner._id],
  });

  // The same conditional update the claim route runs.
  const claim = (userId: Types.ObjectId) =>
    lib.Bounty.findOneAndUpdate(
      {
        _id: bounty._id,
        status: 'open',
        slotsFilled: { $ne: userId },
        $expr: { $lt: [{ $size: '$slotsFilled' }, '$slotsRequired'] },
      },
      [
        { $set: { slotsFilled: { $concatArrays: ['$slotsFilled', [userId]] } } },
        { $set: { status: { $cond: [{ $gte: [{ $size: '$slotsFilled' }, '$slotsRequired'] }, 'filled', 'open'] } } },
      ],
      { new: true, updatePipeline: true }
    );

  const results = await Promise.all(claimers.map((user) => claim(user._id)));
  assert.equal(results.filter(Boolean).length, 2);
  const final = await lib.Bounty.findById(bounty._id).lean();
  assert.equal(final?.slotsFilled.length, 3);
  assert.equal(final?.status, 'filled');
});

it('messaging never crosses campuses, even after a completed session', async () => {
  const here = await makeUser();
  const there = await makeUser({ campus: 'IIM Bangalore', email: `x${seq}@iimb.ac.in` });
  await lib.InterviewSlot.create({
    mentor: there._id,
    campus: 'IIM Bangalore',
    startAt: new Date(Date.now() - 86_400_000),
    endAt: new Date(Date.now() - 82_800_000),
    sessionType: 'general_qa',
    status: 'completed',
    bookedBy: here._id,
  });
  const check = await lib.connections.checkConnection(String(here._id), 'student', String(there._id));
  assert.equal(check.allowed, false);
});

it('messaging opens after a completed session on the same campus', async () => {
  const mentor = await makeUser({ role: 'mentor', year: 2, senior: true });
  const mentee = await makeUser();
  await lib.InterviewSlot.create({
    mentor: mentor._id,
    campus: 'IIM Ahmedabad',
    startAt: new Date(Date.now() - 86_400_000),
    endAt: new Date(Date.now() - 82_800_000),
    sessionType: 'mock_interview',
    status: 'completed',
    bookedBy: mentee._id,
  });
  const check = await lib.connections.checkConnection(String(mentee._id), 'student', String(mentor._id));
  assert.deepEqual(check, { allowed: true, reason: 'completed_session' });
});

it('quest rewards pay their amount once, and fixed-rate actions ignore a supplied amount', async () => {
  const user = await makeUser();
  const id = String(user._id);
  const { stableId } = await import('@/lib/game/ids');
  const entity = stableId(`quest:${id}:2026-03-10:tasks`);

  const results = await Promise.all(
    [0, 1, 2].map(() => lib.gamification.award(id, 'quest_reward', { entity, amount: 15 }))
  );
  assert.equal(results.filter((r) => r.awarded).length, 1);
  assert.equal(results.find((r) => r.awarded)?.amount, 15);

  // A caller cannot inflate an ordinary award.
  const fixed = await lib.gamification.award(id, 'task_completed', { entity: new Types.ObjectId(), amount: 9999 });
  assert.equal(fixed.amount, 8);

  const fresh = await lib.User.findById(user._id).lean();
  assert.equal(fresh?.points, 23);
});

it('a streak shield is spent to survive a missed day, and earned at a milestone', async () => {
  const day = 86_400_000;
  const user = await makeUser({ streak: 9, streakShields: 1, lastCheckInAt: new Date(Date.now() - 3 * day) });
  const result = await lib.gamification.recordCheckIn(String(user._id));
  assert.equal(result.streak, 9);
  assert.equal(result.shieldsUsed, 1);
  assert.equal((await lib.User.findById(user._id).lean())?.streakShields, 0);

  const climber = await makeUser({ streak: 13, lastCheckInAt: new Date(Date.now() - day) });
  const milestone = await lib.gamification.recordCheckIn(String(climber._id));
  assert.equal(milestone.milestone, 14);
  assert.equal((await lib.User.findById(climber._id).lean())?.streakShields, 1);
});

it('reminders go out once per key, however often the job runs, and skip daily habits', async () => {
  const { runReminders } = await import('@/lib/jobs/reminders');
  const Task = (await import('@campus/core/models/Task')).default;
  const Notification = (await import('@campus/core/models/Notification')).default;

  const mentor = await makeUser({ role: 'mentor', year: 2, senior: true });
  const mentee = await makeUser();
  const now = new Date();
  await lib.InterviewSlot.create({
    mentor: mentor._id,
    campus: 'IIM Ahmedabad',
    startAt: new Date(now.getTime() + 40 * 60_000),
    endAt: new Date(now.getTime() + 85 * 60_000),
    sessionType: 'mock_interview',
    status: 'booked',
    bookedBy: mentee._id,
  });
  await Task.create({ user: mentee._id, title: 'Submit SOP', dueAt: new Date(now.getTime() + 5 * 3_600_000) });
  const template = await Task.create({ user: mentee._id, title: 'Read news', isTemplate: true, recurrence: 'daily' });
  await Task.create({ user: mentee._id, title: 'Read news', dueAt: new Date(now.getTime() + 3_600_000), recurrenceParent: template._id });

  const first = await runReminders(now);
  assert.equal(first.sent.session_1h, 2, 'both people reminded');
  assert.equal(first.sent.task_due, 1, 'the habit is not');

  const second = await runReminders(now);
  assert.equal(Object.values(second.sent).reduce((a, b) => a + b, 0), 0);
  assert.ok(second.skipped >= 3);

  assert.equal(await Notification.countDocuments({ user: mentee._id, kind: 'session_reminder' }), 1);
});

it('admin rules: no self-changes, the last admin stays, campus-scoped, and every change is audited', async () => {
  const { changeRole, suspend } = await import('@campus/core/admin/people');
  const AuditLog = (await import('@campus/core/models/AuditLog')).default;

  const admin = await makeUser({ role: 'admin', year: 2, campus: 'IIM Lucknow', email: `adm${seq}@iiml.ac.in` });
  const student = await makeUser({ campus: 'IIM Lucknow', email: `stu${seq}@iiml.ac.in` });
  const elsewhere = await makeUser({ campus: 'IIM Kozhikode', email: `k${seq}@iimk.ac.in` });
  const actor = {
    id: String(admin._id), name: 'Admin', email: '', campus: 'IIM Lucknow', batch: '', portal: 'management' as const, course: '', department: '', years: 2, year: 2, senior: true,
    role: 'admin' as const, canMentor: true, canModerate: true, canReadReport: true, isAdmin: true, canPostReferrals: true, twoFactorEnabled: true, sid: 'test',
  };

  await assert.rejects(changeRole(actor, actor.id, 'student', ''), /own role/);
  await assert.rejects(changeRole(actor, String(elsewhere._id), 'moderator', ''), /not on your campus/);

  await changeRole(actor, String(student._id), 'moderator', 'Runs the consult club');
  assert.equal((await lib.User.findById(student._id).lean())?.role, 'moderator');

  // Promote the student to admin, then try to demote the other: allowed, since one remains.
  await changeRole(actor, String(student._id), 'admin', '');
  const second = { ...actor, id: String(student._id) };
  await changeRole(second, String(admin._id), 'student', '');
  // Now `student` is the only admin; demoting them via the first account is refused.
  const formerAdmin = { ...actor, role: 'admin' as const };
  await assert.rejects(changeRole(formerAdmin, String(student._id), 'student', ''), /last admin/);

  await assert.rejects(suspend(second, String(admin._id), '   '), (error: Error) => /fields need fixing/.test(error.message));

  const entries = await AuditLog.find({ campus: 'IIM Lucknow', action: 'role.changed' }).lean();
  assert.equal(entries.length, 3);
  assert.deepEqual(entries.map((entry) => entry.detail.to).sort(), ['admin', 'moderator', 'student']);
});

it('the audit log refuses updates', async () => {
  const AuditLog = (await import('@campus/core/models/AuditLog')).default;
  const entry = await AuditLog.create({ actor: new Types.ObjectId(), campus: 'X', action: 'comp.created', targetType: 'comp' });
  await assert.rejects(AuditLog.updateOne({ _id: entry._id }, { $set: { action: 'comp.archived' } }), /append-only/);
});

it('two-step verification: enrol, codes work once, recovery codes are single-use', async () => {
  const OTPAuth = await import('otpauth');
  const { open } = await import('@campus/core/security/secret-box');
  const twoFactor = await import('@campus/core/security/two-factor');
  const user = await lib.User.create({
    name: 'Two Step', email: 'twostep@iima.ac.in', password: 'password123', campus: 'IIM Ahmedabad', batch: '2025-27', year: 2, role: 'admin',
  });
  const id = String(user._id);

  await twoFactor.beginEnrollment(id);
  const pending = await lib.User.findById(id).select('+twoFactor.pendingSecret').lean();
  const secret = open(pending!.twoFactor!.pendingSecret!)!;
  const totp = new OTPAuth.TOTP({ secret: OTPAuth.Secret.fromBase32(secret), digits: 6, period: 30, algorithm: 'SHA1' });

  await assert.rejects(twoFactor.confirmEnrollment(id, '000000'), /did not match/);
  const codes = await twoFactor.confirmEnrollment(id, totp.generate());
  assert.equal(codes.length, 10);

  const stored = await lib.User.findById(id).select('+twoFactor.secret +twoFactor.recoveryCodes').lean();
  assert.ok(stored!.twoFactor!.secret!.startsWith('v1.'), 'secret is sealed at rest');
  assert.ok(!stored!.twoFactor!.recoveryCodes!.includes(codes[0]), 'recovery codes are hashed');

  // The code used to confirm cannot be replayed for a step-up.
  assert.equal(await twoFactor.verifyCode(id, totp.generate()), false);

  // A recovery code works once.
  assert.equal(await twoFactor.verifyCode(id, codes[0].toUpperCase()), true);
  assert.equal(await twoFactor.verifyCode(id, codes[0]), false);
  assert.equal((await twoFactor.status(id)).recoveryCodesLeft, 9);

  // A step-up is bound to the session it was granted for.
  await twoFactor.grantStepUp(id, 'session-a', codes[1]);
  assert.equal(await twoFactor.hasStepUp(id, 'session-a'), true);
  assert.equal(await twoFactor.hasStepUp(id, 'session-b'), false);
  assert.equal(await twoFactor.hasStepUp(id, undefined), false);

  // Signing out everywhere drops step-ups and refuses older sessions.
  const { revokeAllSessions } = await import('@campus/core/security/sessions');
  await revokeAllSessions(id);
  assert.equal(await twoFactor.hasStepUp(id, 'session-a'), false);
  assert.ok((await lib.User.findById(id).lean())!.sessionsRevokedAt);

  // Turning it off needs a valid code.
  await assert.rejects(twoFactor.disable(id, 'wrong-code'), /did not work/);
  await twoFactor.disable(id, codes[2]);
  assert.equal((await twoFactor.status(id)).enabled, false);
});

it('engagement counts active people per week, returners, and feature use — for one campus only', async () => {
  const { campusEngagement } = await import('@/lib/admin/engagement');
  const campus = 'IIM Shillong';
  const now = new Date('2026-12-09T12:00:00Z');
  const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000);
  const person = async (email: string, role: 'student' | 'placement_office' = 'student') =>
    (await lib.User.create({ name: email, email, password: 'password123', campus, batch: '2025-27', year: 1, role }))._id;
  const [a, b, c] = await Promise.all([person('a@iims.ac.in'), person('b@iims.ac.in'), person('c@iims.ac.in')]);
  const staff = await person('staff@iimk.ac.in', 'placement_office');
  const outsider = (await lib.User.create({ name: 'Out', email: 'out@iimb.ac.in', password: 'password123', campus: 'IIM Bangalore', batch: '2025-27', year: 1 }))._id;

  type Action = 'daily_check_in' | 'task_completed' | 'mock_attended';
  const entry = (user: Types.ObjectId, action: Action, when: Date) =>
    lib.LedgerEntry.create({ user, action, track: 'points', amount: 1, day: when.toISOString().slice(0, 10), createdAt: when });
  await Promise.all([
    entry(a, 'daily_check_in', daysAgo(1)),
    entry(a, 'task_completed', daysAgo(2)),
    entry(a, 'daily_check_in', daysAgo(9)), // a came back
    entry(b, 'daily_check_in', daysAgo(10)), // b did not
    entry(c, 'mock_attended', daysAgo(40)), // outside 30 days
    entry(staff, 'daily_check_in', daysAgo(1)), // staff are not members
    entry(outsider, 'daily_check_in', daysAgo(1)), // another campus
  ]);

  const result = await campusEngagement(campus, now);
  assert.equal(result.members, 3);
  assert.equal(result.activeThisWeek, 1);
  assert.equal(result.activeLast30Days, 2);
  assert.equal(result.returningRate, 0.5);
  assert.equal(result.weeks.length, 8);
  assert.equal(result.weeks.at(-1)!.active, 1);
  assert.equal(result.weeks.at(-2)!.active, 2);
  assert.equal(result.weeks.at(-6)!.active, 1);
  const checkins = result.features.find((feature) => feature.key === 'checkin')!;
  assert.deepEqual([checkins.people, checkins.actions], [2, 3]);
  assert.equal(result.features.find((feature) => feature.key === 'mocks')!.people, 0);
});
