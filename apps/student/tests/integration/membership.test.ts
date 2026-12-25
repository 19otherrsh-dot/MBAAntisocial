/**
 * Colleges and memberships: one person at two colleges, each with its own
 * role and standing, and the migration that gets existing accounts there.
 */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import mongoose, { Types } from 'mongoose';
import { isolatedDatabase, it } from '@campus/core/testing/db';

const load = async () => ({
  User: (await import('@campus/core/models/User')).default,
  Institute: (await import('@campus/core/models/Institute')).default,
  access: await import('@campus/core/membership/access'),
  service: await import('@campus/core/membership/service'),
  people: await import('@campus/core/admin/people'),
  directory: await import('@campus/core/institutes/directory'),
  connections: await import('@/lib/connections'),
});
let lib: Awaited<ReturnType<typeof load>>;
isolatedDatabase('membership', async () => { lib = await load(); });

let seq = 0;
const person = (campus: string, extra: Record<string, unknown> = {}) =>
  lib.User.create({ name: `Person ${(seq += 1)}`, email: `m${seq}@example.edu`, password: 'password123', campus, batch: '2025-27', year: 1, ...extra });
const actorFor = (user: { _id: Types.ObjectId; name: string }, campus: string) => ({
  id: String(user._id), name: user.name, email: '', campus, batch: '', portal: 'management' as const, course: '', department: '', years: 2, year: 2, senior: true, role: 'admin' as const,
  canMentor: true, canModerate: true, canReadReport: true, isAdmin: true, canPostReferrals: true, twoFactorEnabled: true, sid: 's',
});
const reload = async (id: unknown) => (await lib.User.findById(id).lean())!;

it('a new account is a member of its home college', async () => {
  const user = await reload((await person('Home A', { role: 'mentor', year: 2 }))._id);
  assert.equal(user.memberships.length, 1);
  assert.deepEqual([user.memberships[0].campus, user.memberships[0].role, user.memberships[0].year], ['Home A', 'mentor', 2]);
});

it('one person can belong to two colleges, once each', async () => {
  const user = await person('Two A');
  const id = String(user._id);
  const second = { campus: 'Two B', role: 'alumni' as const, batch: '2020-22', year: 2 as const };
  // Two clicks on the same invitation still make one membership.
  const joined = await Promise.all([lib.service.joinCollege(id, second), lib.service.joinCollege(id, second)]);
  assert.deepEqual(joined.sort(), [false, true]);

  const fresh = await reload(id);
  assert.deepEqual(fresh.memberships.map((m) => m.campus), ['Two A', 'Two B']);
  assert.equal(fresh.campus, 'Two A', 'home does not move');
  for (const campus of ['Two A', 'Two B']) assert.equal(await lib.User.countDocuments(lib.access.membersOf(campus)), 1);

  // The cookie picks between their own memberships only.
  const other = String(fresh.memberships[1]._id);
  assert.equal(lib.access.activeMembership(fresh, other)?.campus, 'Two B');
  assert.equal(lib.access.activeMembership(fresh, String(new Types.ObjectId()))?.campus, 'Two A');
});

it('an admin changes and suspends someone at their own college only', async () => {
  const user = await person('Own A');
  const id = String(user._id);
  await lib.service.joinCollege(id, { campus: 'Own B', role: 'student', batch: '2025-27', year: 1 });
  const admin = await person('Own B', { role: 'admin' });
  const actor = actorFor(admin, 'Own B');

  await lib.people.changeRole(actor, id, 'moderator', '');
  await lib.people.suspend(actor, id, 'Testing');
  let fresh = await reload(id);
  assert.equal(fresh.role, 'student', 'the home role is untouched');
  assert.equal(fresh.suspendedAt, undefined);
  assert.equal(lib.access.membershipAt(fresh, 'Own B')?.role, 'moderator');
  assert.equal(lib.access.activeMembership(fresh, String(fresh.memberships[1]._id))?.campus, 'Own A', 'sent home when suspended elsewhere');
  assert.equal(lib.access.isLockedOut(fresh), false);

  await lib.people.suspend(actorFor(await person('Own A', { role: 'admin' }), 'Own A'), id, 'Testing');
  fresh = await reload(id);
  assert.ok(fresh.suspendedAt, 'the home copy follows its membership');
  assert.equal(lib.access.isLockedOut(fresh), true);

  await assert.rejects(lib.people.suspend(actorFor(admin, 'Own C'), id, 'Nope'), /not on your campus/);
});

it('one college cannot reset the two-step verification of another college’s staff', async () => {
  const user = await person('Staff A', { role: 'admin' });
  await lib.service.joinCollege(String(user._id), { campus: 'Staff B', role: 'student', batch: '2025-27', year: 1 });
  const actor = actorFor(await person('Staff B', { role: 'admin' }), 'Staff B');
  await assert.rejects(lib.people.resetTwoFactor(actor, String(user._id), 'lost'), /another college/);
});

it('people are shown as members of the college being looked at', async () => {
  const user = await person('Seen A', { batch: '2025-27' });
  await lib.service.joinCollege(String(user._id), { campus: 'Seen B', role: 'alumni', batch: '2019-21', year: 2 });
  const lean = await lib.User.findById(user._id).select('name batch year role campus portal course department years senior memberships').lean();
  const post = { _id: new Types.ObjectId(), author: lean, comments: [{ author: lean }] };
  const there = lib.access.seenFrom('Seen B', post);
  assert.deepEqual([there.author!.batch, there.author!.role, there.comments[0].author!.batch], ['2019-21', 'alumni', '2019-21']);
  assert.ok(!JSON.stringify(there).includes('memberships'), 'other colleges are not revealed');
  assert.equal(lib.access.seenFrom('Seen C', post).author!.batch, '2025-27');
});

it('messaging needs a college in common, for moderators too', async () => {
  const moderator = await person('Msg A', { role: 'moderator' });
  const far = await person('Msg B');
  const check = () => lib.connections.checkConnection(String(moderator._id), 'moderator', String(far._id));
  assert.equal((await check()).allowed, false);
  await lib.service.joinCollege(String(far._id), { campus: 'Msg A', role: 'student', batch: '2025-27', year: 1 });
  assert.equal((await check()).reason, 'moderator');
});

it('a domain or web address belongs to one college', async () => {
  const make = (key: string, extra: object) => lib.Institute.create({ key, name: key, slug: lib.directory.slugify(key), ...extra });
  await make('Dom A', { emailDomains: ['a.edu'], hosts: ['a.example.com'] });
  await make('Dom B', {});
  await make('Dom C', {});
  await assert.rejects(make('Dom D', { emailDomains: ['b.edu', 'a.edu'] }), /E11000/);
  await assert.rejects(make('Dom E', { hosts: ['a.example.com'] }), /E11000/);
  lib.directory.institutes.forget();
  assert.equal((await lib.directory.institutes.byEmail('x@students.a.edu'))?.key, 'Dom A');
  assert.equal(await lib.directory.institutes.byEmail('x@nota.edu'), null);
  assert.equal((await lib.directory.institutes.byHost('A.example.com:443'))?.key, 'Dom A');
});

it('the migration covers every account, changes nothing old, and survives a round trip', async () => {
  const migration = createRequire(import.meta.url ?? __filename)('../../../../migrations/20261224000100-institutes-and-memberships.cjs');
  const db = mongoose.connection.db!;
  const users = db.collection('users');
  const before = new Date('2025-08-01');
  const legacy = {
    name: 'Legacy', email: 'legacy@example.edu', campus: 'Unlisted College', batch: '2024-26', year: 2, role: 'moderator',
    suspendedAt: before, suspendedBy: new Types.ObjectId(), suspensionReason: 'Spam', createdAt: before,
  };
  const { insertedId } = await users.insertOne({ ...legacy });
  await migration.up(db);
  await migration.up(db); // Safe to run again.

  const migrated = await reload(insertedId);
  assert.equal(migrated.memberships.length, 1);
  const [home] = migrated.memberships;
  assert.deepEqual([home.campus, home.role, home.batch, home.year, home.suspensionReason], ['Unlisted College', 'moderator', '2024-26', 2, 'Spam']);
  assert.deepEqual([home.suspendedAt, home.joinedAt], [before, before]);
  assert.ok(!('alumniConfirmedAt' in home));
  assert.equal(await users.countDocuments({ 'memberships.0': { $exists: false } }), 0);
  assert.ok(await lib.Institute.exists({ key: 'IIM Ahmedabad' }));
  assert.ok(await lib.Institute.exists({ key: 'Unlisted College', openSignup: true }));

  await lib.service.joinCollege(String(insertedId), { campus: 'IIM Indore', role: 'alumni', batch: '2018-20', year: 2 });
  await lib.Institute.create({ key: 'From the screen', name: 'Renamed later', slug: 'from-the-screen', emailDomains: ['screen.edu'] });

  await migration.down(db);
  const reverted = (await users.findOne({ _id: insertedId }))!;
  assert.ok(!('memberships' in reverted));
  for (const [field, value] of Object.entries(legacy)) assert.deepEqual(reverted[field], value, field);
  assert.equal(await db.collection('institutes').countDocuments(), 0);

  await migration.up(db);
  assert.deepEqual((await reload(insertedId)).memberships.map((m) => m.campus), ['Unlisted College', 'IIM Indore']);
  assert.equal((await lib.Institute.findOne({ key: 'From the screen' }))?.emailDomains[0], 'screen.edu');
});
