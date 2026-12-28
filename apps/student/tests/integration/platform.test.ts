/** Creating colleges, inviting people, limits, and the background queue. */
import assert from 'node:assert/strict';
import { Types } from 'mongoose';
import { isolatedDatabase, it } from '@campus/core/testing/db';
import type { CollegeFields } from '@campus/core/platform/schemas';
import { PORTAL_IDS } from '@campus/core/portals';
import type { JobHandler } from '@campus/core/jobs/queue';

const load = async () => ({
  User: (await import('@campus/core/models/User')).default,
  Institute: (await import('@campus/core/models/Institute')).default,
  Invitation: (await import('@campus/core/models/Invitation')).default,
  AuditLog: (await import('@campus/core/models/AuditLog')).default,
  Job: (await import('@campus/core/models/BackgroundJob')).default,
  Resource: (await import('@campus/core/models/Resource')).default,
  colleges: await import('@campus/core/platform/colleges'),
  invitations: await import('@campus/core/invitations/service'),
  usage: await import('@campus/core/plans/usage'),
  queue: await import('@campus/core/jobs/queue'),
  digest: await import('@/lib/jobs/digest'),
  directory: await import('@campus/core/institutes/directory'),
  access: await import('@campus/core/membership/access'),
  handler: await import('@campus/core/api/handler'),
  people: await import('@campus/core/admin/people'),
});
let lib: Awaited<ReturnType<typeof load>>;
isolatedDatabase('platform', async () => { lib = await load(); });

const operator = { id: String(new Types.ObjectId()), name: 'Operator', role: 'operator' };
const college = (name: string, extra: Partial<CollegeFields> = {}): CollegeFields => ({
  name, emailDomains: [], openSignup: false, hosts: [], apps: { student: true, alumni: false }, feed: 'platform', portals: [], programmes: [], departments: [],
  plan: 'pilot', limits: {}, branding: { logoUrl: '', colour: '' }, ...extra,
});
let seq = 0;
const person = (campus: string, extra: Record<string, unknown> = {}) =>
  lib.User.create({ name: `Person ${(seq += 1)}`, email: `p${seq}@example.edu`, password: 'password123', campus, batch: '2025-27', year: 1, ...extra });
const tokenOf = (url: string | null) => new URL(url!).searchParams.get('token')!;

it('a college with one field is joined in that field, and nobody already there loses theirs', async () => {
  const campus = 'One Field College';
  const { id } = await lib.colleges.createCollege(operator, college(campus, { portals: ['law'] }));
  const invited = async (email: string, portal: 'law' | 'engineering') => {
    const { url } = await lib.invitations.invite(operator, { campus, email, role: 'student' });
    const token = tokenOf(url);
    assert.deepEqual((await lib.invitations.previewInvitation(token)).portals, ['law']);
    return lib.invitations.acceptAsNewcomer(token, { name: 'Invited', password: 'a long password', studies: { portal, course: portal === 'law' ? 'BA LLB' : 'B.Tech', department: '', years: 4, year: 1 } });
  };
  await assert.rejects(invited('engineer@one.edu', 'engineering'), (error: { fields?: unknown }) => /do not|does not have that field/.test(JSON.stringify(error)));
  // Refused before it was used, so the same link still works for the right field.
  assert.equal(await lib.Invitation.countDocuments({ email: 'engineer@one.edu', acceptedAt: { $exists: false } }), 1);
  await invited('lawyer@one.edu', 'law');

  // The college turns to engineering. The lawyer stays one, and an admin can still correct their year.
  await lib.colleges.updateCollege(operator, id, college(campus, { portals: ['engineering'] }));
  const lawyer = (await lib.User.findOne({ email: 'lawyer@one.edu' }).lean())!;
  assert.equal(lawyer.portal, 'law');
  const admin = { ...operator, email: '', campus, role: 'admin' as const, isAdmin: true } as never;
  await lib.people.setStudies(admin, String(lawyer._id), { portal: 'law', course: 'BA LLB', department: '', years: 5, year: 2 });
  await assert.rejects(lib.people.setStudies(admin, String(lawyer._id), { portal: 'medicine', course: 'MBBS', department: '', years: 5, year: 2 }));
});

it('a college is created, changed and paused, each on its own audit log', async () => {
  const { id, key } = await lib.colleges.createCollege(operator, college('New Uni', { emailDomains: ['new.edu'] }));
  assert.equal((await lib.directory.institutes.byEmail('a@new.edu'))?.key, 'New Uni');

  await assert.rejects(lib.colleges.createCollege(operator, college('New Uni')), (error: { details: Record<string, string> }) => /already a college/.test(error.details.name));
  await assert.rejects(
    lib.colleges.createCollege(operator, college('Other Uni', { emailDomains: ['new.edu'] })),
    (error: { details: Record<string, string> }) => /new\.edu already belongs/.test(error.details.emailDomains)
  );

  // Renaming changes what people see, never the key their data is stored under.
  await lib.colleges.updateCollege(operator, id, college('New University', { emailDomains: ['new.edu'] }));
  await lib.colleges.updateCollege(operator, id, college('New University', { emailDomains: ['new.edu'] }));
  const renamed = await lib.directory.instituteFor(key);
  assert.deepEqual([renamed.key, renamed.name], ['New Uni', 'New University']);

  await lib.colleges.setCollegeStatus(operator, id, 'paused', 'Testing');
  assert.equal((await lib.directory.instituteFor(key)).status, 'paused');

  const log = await lib.AuditLog.find({ campus: key }).sort({ createdAt: 1 }).lean();
  assert.deepEqual(log.map((entry) => entry.action), ['college.created', 'college.updated', 'college.paused'], 'saving with no change logs nothing');
  assert.deepEqual(log[1].detail.fields, ['name']);
});

it('a pilot is set, changed and ended, and written to the college’s log', async () => {
  const { id, key } = await lib.colleges.createCollege(operator, college('Pilot Uni', { apps: { student: true, alumni: true } }));
  assert.equal((await lib.colleges.collegeById(id)).pilot, null);
  const startedAt = new Date('2026-01-05');
  await lib.colleges.setPilot(operator, id, { startedAt, weeks: 8, goals: { joined: 20, returned: 20, answered: 50 } });
  const { pilot } = await lib.directory.instituteFor(key);
  assert.deepEqual([pilot?.startedAt, pilot?.weeks, pilot?.goals.joined], [startedAt, 8, 20]);
  // Editing the college leaves its pilot alone.
  await lib.colleges.updateCollege(operator, id, college('Pilot University', { apps: { student: true, alumni: true } }));
  assert.equal((await lib.colleges.collegeById(id)).pilot?.weeks, 8);
  await assert.rejects(lib.colleges.setPilot(operator, id, { startedAt, weeks: 0, goals: { joined: 0, returned: 20, answered: 50 } }));
  await lib.colleges.setPilot(operator, id, null);
  assert.equal((await lib.colleges.collegeById(id)).pilot, null);
  assert.equal(await lib.AuditLog.countDocuments({ campus: key, action: 'college.pilot' }), 2);
});

it('an invitation makes a new account at the college, once', async () => {
  const { key } = await lib.colleges.createCollege(operator, college('Invite Uni'));
  const { url, delivered } = await lib.invitations.invite(operator, { campus: key, email: 'Dean@invite.edu', role: 'admin' });
  assert.equal(delivered, false, 'no email provider in tests, so the link is handed back');
  const token = tokenOf(url);
  assert.ok(!JSON.stringify(await lib.Invitation.find().lean()).includes(token), 'only a hash is stored');
  assert.deepEqual(await lib.invitations.previewInvitation(token), { college: 'Invite Uni', email: 'dean@invite.edu', role: 'admin', portals: [...PORTAL_IDS], hasAccount: false });

  const input = { name: 'The Dean', password: 'a long password' };
  const tries = await Promise.allSettled([lib.invitations.acceptAsNewcomer(token, input), lib.invitations.acceptAsNewcomer(token, input)]);
  assert.equal(tries.filter((result) => result.status === 'fulfilled').length, 1);
  const dean = (await lib.User.findOne({ email: 'dean@invite.edu' }).lean())!;
  assert.deepEqual([dean.campus, dean.role, dean.memberships.length], [key, 'admin', 1]);
  assert.equal(dean.emailVerifiedAt, undefined, 'a link passed on by hand proves nothing about the address');
  await assert.rejects(lib.invitations.previewInvitation(token), /expired or was already used/);
});

it('someone with an account joins a second college, and nobody else can use their link', async () => {
  const { key } = await lib.colleges.createCollege(operator, college('Second Uni'));
  const member = await person('First Uni');
  const stranger = await person('First Uni');
  const token = tokenOf((await lib.invitations.invite(operator, { campus: key, email: member.email, role: 'alumni' })).url);

  await assert.rejects(lib.invitations.acceptAsMember(token, String(stranger._id), {}), /This invitation is for/);
  await assert.rejects(lib.invitations.acceptAsNewcomer(token, { name: 'Someone', password: 'a long password' }), /already have an account/);
  const { membershipId } = await lib.invitations.acceptAsMember(token, String(member._id), { batch: '2019-21' });

  const fresh = (await lib.User.findById(member._id).lean())!;
  const second = lib.access.activeMembership(fresh, membershipId)!;
  assert.deepEqual([second.campus, second.role, second.batch], [key, 'alumni', '2019-21']);
  assert.ok(second.alumniConfirmedAt, 'the college vouched for them by inviting them');
  assert.equal(fresh.role, 'student');
  await assert.rejects(lib.invitations.invite(operator, { campus: key, email: member.email, role: 'admin' }), /already a member/);
});

it('an invited student says what they study, and can host if they are far enough along', async () => {
  const { key } = await lib.colleges.createCollege(operator, college('Studies Uni'));
  const join = async (email: string, year: number) => {
    const token = tokenOf((await lib.invitations.invite(operator, { campus: key, email, role: 'student' })).url);
    await lib.invitations.acceptAsNewcomer(token, { name: 'Invited', password: 'a long password', studies: { portal: 'law', course: 'BA LLB', department: '', years: 5, year } });
    const { portal, year: now, senior, role, memberships } = (await lib.User.findOne({ email }).lean())!;
    return [portal, now, senior, role, memberships[0].portal, memberships[0].role];
  };
  assert.deepEqual(await join('first@studies.edu', 1), ['law', 1, false, 'student', 'law', 'student']);
  assert.deepEqual(await join('fourth@studies.edu', 4), ['law', 4, true, 'mentor', 'law', 'mentor']);
});

it('a full college takes nobody else, and gives the invitation back', async () => {
  const { key } = await lib.colleges.createCollege(operator, college('Small Uni', { limits: { members: 1 } }));
  await person(key);
  const token = tokenOf((await lib.invitations.invite(operator, { campus: key, email: 'late@small.edu', role: 'student' })).url);
  await assert.rejects(lib.invitations.acceptAsNewcomer(token, { name: 'Too Late', password: 'a long password' }), /member limit/);
  assert.equal((await lib.invitations.previewInvitation(token)).email, 'late@small.edu');
});

it('someone whose colleges are not in this app can still join one, and do nothing else', async () => {
  const { id, key } = await lib.colleges.createCollege(operator, college('Alumni Only Uni', { apps: { student: false, alumni: true } }));
  const member = String((await person(key))._id);
  const act = (anyCollege?: boolean) => lib.handler.resolveActor(member, Date.now(), 'sid', undefined, anyCollege);
  await assert.rejects(act(), (error: { code: string }) => error.code === 'college_unavailable');
  assert.equal((await act(true)).id, member);

  await lib.colleges.updateCollege(operator, id, college('Alumni Only Uni'));
  assert.equal((await act()).campus, key);
});

it('counted allowances hold under a burst and can be handed back', async () => {
  const { key } = await lib.colleges.createCollege(operator, college('Meter Uni', { limits: { emails: 5, storageMb: 1 } }));
  const results = await Promise.all(Array.from({ length: 20 }, () => lib.usage.takeUsage(key, 'emails', 1)));
  assert.equal(results.filter(Boolean).length, 5);
  assert.equal(await lib.usage.takeUsage(key, 'storageMb', 0.8), true);
  assert.equal(await lib.usage.takeUsage(key, 'storageMb', 0.8), false);
  await lib.usage.giveBackUsage(key, 'storageMb', 0.8);
  assert.equal(await lib.usage.takeUsage(key, 'storageMb', 0.8), true);
  const lines = await lib.usage.usageOf(await lib.directory.instituteFor(key));
  assert.deepEqual(lines.find((line) => line.metric === 'emails'), { metric: 'emails', used: 5, limit: 5 });
});

it('a job is done once, picks up where it stopped, and gives up after enough failures', async () => {
  const seen: number[] = [];
  let slice = 0;
  const counting: JobHandler<{ upTo: number }> = {
    type: 'count',
    async run({ upTo }, job) {
      slice += 1;
      for (let n = ((job.cursor as number) ?? 0) + 1; n <= upTo; n += 1) {
        await job.save(n);
        seen.push(n);
        if (n === 3 && slice === 1) return { done: false };
        if (n === 5 && slice === 2) throw new Error('server went away');
      }
      return { done: true, result: 'all' };
    },
  };
  const handlers = [counting as JobHandler];
  assert.equal(await lib.queue.enqueue({ type: 'count', payload: { upTo: 6 }, dedupeKey: 'one' }), true);
  assert.equal(await lib.queue.enqueue({ type: 'count', payload: { upTo: 6 }, dedupeKey: 'one' }), false);

  await Promise.all([lib.queue.drain(handlers, 5_000), lib.queue.drain(handlers, 5_000)]);
  // The failure waits before its retry; bring that forward.
  await lib.Job.updateOne({ type: 'count' }, { $set: { runAt: new Date() } });
  await lib.queue.drain(handlers, 5_000);
  assert.deepEqual(seen, [1, 2, 3, 4, 5, 6]);
  assert.deepEqual((await lib.Job.findOne({ type: 'count' }).lean())?.status, 'done');

  // One whose worker died is picked up by another once its claim lapses.
  await lib.Job.create({ type: 'count', payload: { upTo: 0 }, status: 'running', lockId: 'gone', lockedUntil: new Date(Date.now() - 1), attempts: 1 });
  assert.equal((await lib.queue.drain(handlers, 5_000)).done, 1);

  const broken: JobHandler = { type: 'broken', run: async () => { throw new Error('always'); } };
  await lib.queue.enqueue({ type: 'broken' });
  for (let n = 0; n < lib.queue.MAX_ATTEMPTS; n += 1) {
    await lib.queue.drain([broken], 5_000);
    await lib.Job.updateOne({ type: 'broken', status: 'queued' }, { $set: { runAt: new Date() } });
  }
  const { failed } = await lib.queue.jobOverview();
  assert.deepEqual(failed.map((job) => [job.type, job.error]), [['broken', 'always']]);
  await lib.queue.retryJob(failed[0]._id);
  assert.equal((await lib.Job.findById(failed[0]._id).lean())?.status, 'queued');
});

it('the digest goes to each college’s own people, within its email limit', async () => {
  const { key } = await lib.colleges.createCollege(operator, college('Digest Uni', { limits: { emails: 2 } }));
  const wants = { notificationPrefs: { digest: true } };
  const [first, second] = [await person(key, wants), await person(key, wants)];
  await person(key, wants);
  await person(key);
  await person('First Uni', wants);
  await lib.Resource.create({
    title: 'Pricing notes', course: 'Marketing', kind: 'class_notes', campus: key, author: first._id, fileUrl: 'https://example.com/a.pdf', fileName: 'a.pdf',
    professor: 'P', term: 'Term I', description: '', fileType: 'pdf', fileSize: 1000, honorCodeAffirmed: true,
  });

  assert.ok((await lib.digest.queueDigests()) > 0);
  assert.equal(await lib.digest.queueDigests(), 0, 'once a week');
  const sent: string[] = [];
  await lib.queue.drain([lib.digest.digestHandler(async (message) => { sent.push(message.to); return true; }) as JobHandler], 20_000);
  assert.deepEqual(sent, [first.email, second.email]);
  assert.deepEqual((await lib.Job.findOne({ campus: key }).lean())?.result, { sent: 2, reason: 'monthly email limit reached' });
});
