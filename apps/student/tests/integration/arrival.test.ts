/** The first day at a college, and splitting a cost, against a real MongoDB. */
import assert from 'node:assert/strict';
import { it, isolatedDatabase } from '@campus/core/testing/db';
import type { Actor } from '@campus/core/api/handler';
import type { UserRole } from '@campus/core/constants';

const modules = async () => ({
  User: (await import('@campus/core/models/User')).default,
  Task: (await import('@campus/core/models/Task')).default,
  Bounty: (await import('@campus/core/models/Bounty')).default,
  Notification: (await import('@campus/core/models/Notification')).default,
  InterviewSlot: (await import('@campus/core/models/InterviewSlot')).default,
  connections: await import('@/lib/connections'),
  needs: await import('@/lib/game/needs'),
  splits: await import('@/lib/splits/service'),
  start: await import('@/lib/start/steps'),
  targets: await import('@/lib/moderation/targets'),
});
let lib: Awaited<ReturnType<typeof modules>>;
isolatedDatabase('arrival', async () => { lib = await modules(); });

let seq = 0;
async function person(campus: string, role: UserRole = 'student', senior = false): Promise<Actor> {
  seq += 1;
  const year = senior ? 2 : 1;
  const user = await lib.User.create({ name: `Person ${seq}`, email: `a${seq}@example.ac.in`, campus, batch: '2026-28', portal: 'management', year, senior, role });
  const staff = role === 'admin' || role === 'placement_office';
  return {
    id: String(user._id), name: user.name, email: user.email, campus, batch: user.batch, portal: 'management', course: '', department: '', years: 2, year, senior, role,
    canMentor: senior, canModerate: role === 'admin', canReadReport: staff, isAdmin: role === 'admin', canPostReferrals: role === 'admin', twoFactorEnabled: false, sid: 's',
  };
}
const split = (owner: Actor, slotsRequired = 3) => lib.Bounty.create({ campus: owner.campus, owner: owner.id, title: 'Cab to the airport', totalCost: 1000, slotsRequired, slotsFilled: [owner.id] });
const heard = async (who: Actor) => (await lib.Notification.find({ user: who.id, kind: 'split' }).sort({ _id: 1 }).lean()).map(({ title }) => title);

it('each kind of newcomer gets their own first steps, which tick themselves', async () => {
  const campus = 'First Steps College';
  const [junior, senior, office, admin, alum] = await Promise.all([person(campus), person(campus, 'student', true), person(campus, 'placement_office'), person(campus, 'admin'), person(campus, 'alumni')]);
  const ids = async (who: Actor) => (await lib.start.startFor(who)).map(({ id }) => id);
  assert.deepEqual(await ids(junior), ['lesson', 'task', 'cv', 'target', 'hello']);
  assert.deepEqual(await ids(senior), ['slot', 'question', 'notes', 'hello']);
  assert.deepEqual(await ids(office), ['season', 'library', 'seniors']);
  assert.deepEqual(await ids(admin), ['look', 'help', 'season', 'library', 'seniors', 'students']);
  assert.deepEqual(await ids(alum), []);

  await lib.Task.create({ user: junior.id, title: 'Read the case' });
  assert.deepEqual((await lib.start.startFor(junior)).filter(({ done }) => done).map(({ id }) => id), ['task']);
  // The placement office does not see reports, so it takes a moderator for somebody other than the admin to answer them.
  const answered = async () => (await lib.start.startFor(admin)).find(({ id }) => id === 'help')?.done;
  assert.equal(await answered(), false);
  await person(campus, 'moderator');
  assert.equal(await answered(), true);

  // A student is left alone after a month. A college that is not set up yet is not.
  const later = new Date(Date.now() + 40 * 86_400_000);
  assert.deepEqual(await lib.start.startFor(junior, later), []);
  assert.equal((await lib.start.startFor(admin, later)).length, 6);
});

it('an empty college is known to be empty, and only what was there this morning counts', async () => {
  const lacking = [...(await lib.needs.lackingAt('Nobody Yet College', '2026-03-10'))].sort();
  assert.deepEqual(lacking, ['contests', 'groups', 'library', 'posts', 'sessions']);
});

it('a split cannot be overfilled by people reaching for the last place together', async () => {
  const campus = 'Split College';
  const owner = await person(campus);
  const others = await Promise.all([0, 1, 2, 3, 4].map(() => person(campus)));
  const { _id } = await split(owner);
  const tries = await Promise.allSettled(others.map((who) => lib.splits.takePlace(who, String(_id))));
  assert.equal(tries.filter(({ status }) => status === 'fulfilled').length, 2);
  const after = await lib.Bounty.findById(_id).lean();
  assert.equal(after?.slotsFilled.length, 3);
  assert.equal(after?.status, 'filled');
});

it('a place can be given back, a split called off, and everyone it touches hears', async () => {
  const campus = 'Second Thoughts College';
  const [owner, friend, other, stranger] = await Promise.all([person(campus), person(campus), person(campus), person('Another College')]);
  const id = String((await split(owner))._id);

  await assert.rejects(lib.splits.takePlace(stranger, id), /no longer exists/);
  await lib.splits.takePlace(friend, id);
  await assert.rejects(lib.splits.takePlace(friend, id), /already in/);
  assert.equal((await lib.connections.checkConnection(friend.id, friend.role, owner.id)).allowed, false, 'not full yet');

  // Full: they can settle up, and only they.
  await lib.splits.takePlace(other, id);
  assert.deepEqual(await lib.connections.checkConnection(friend.id, friend.role, other.id), { allowed: true, reason: 'same_split' });
  assert.deepEqual(await heard(owner), [`${friend.name} is in: Cab to the airport`, 'Everyone is in: Cab to the airport']);
  assert.deepEqual(await heard(other), [], 'nobody is told what they just did');

  await assert.rejects(lib.splits.givePlaceBack(owner, id), /not in this split/, 'whoever proposed it calls it off instead');
  await lib.splits.givePlaceBack(other, id);
  assert.equal((await lib.Bounty.findById(id).lean())?.status, 'open');
  assert.equal((await lib.connections.checkConnection(friend.id, friend.role, other.id)).allowed, false);

  await assert.rejects(lib.splits.callOff(friend, id), /no longer exists/, 'not theirs to call off');
  await lib.splits.callOff(owner, id);
  assert.equal(await lib.Bounty.findById(id), null);
  assert.equal((await heard(friend)).at(-1), 'Called off: Cab to the airport');
});

it('a split a moderator takes down is gone for everyone', async () => {
  const campus = 'Moderated College';
  const [owner, friend] = await Promise.all([person(campus), person(campus)]);
  const { _id } = await split(owner);
  const report = { target: _id as never, campus };
  assert.equal((await lib.targets.REPORT_TARGETS.split.preview(report))?.available, true);
  await lib.targets.REPORT_TARGETS.split.hide?.(report, { hiddenAt: new Date(), hiddenBy: owner.id, hiddenReason: 'test' });
  assert.deepEqual(await lib.splits.splitsAt(campus), []);
  await assert.rejects(lib.splits.takePlace(friend, String(_id)), /no longer exists/);
});
