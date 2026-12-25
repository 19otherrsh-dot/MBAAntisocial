/** Who can read, answer and report what in the feed, with colleges sharing it and not. */
import assert from 'node:assert/strict';
import { Types } from 'mongoose';
import { it, isolatedDatabase } from '@campus/core/testing/db';
import type { Actor } from '@campus/core/api/handler';
import type { PostAudience } from '@campus/core/models/Post';
import type { PortalId } from '@campus/core/portals';

const load = async () => ({
  User: (await import('@campus/core/models/User')).default,
  Post: (await import('@campus/core/models/Post')).default,
  Report: (await import('@campus/core/models/Report')).default,
  Institute: (await import('@campus/core/models/Institute')).default,
  AuditLog: (await import('@campus/core/models/AuditLog')).default,
  directory: await import('@campus/core/institutes/directory'),
  reach: await import('@campus/core/feed/reach'),
  access: await import('@/lib/feed/access'),
  reports: await import('@/lib/moderation/file'),
  targets: await import('@/lib/moderation/targets'),
  blocks: await import('@campus/core/safety/blocks'),
  people: await import('@campus/core/admin/people'),
  year: await import('@campus/core/membership/new-year'),
});
let lib: Awaited<ReturnType<typeof load>>;
isolatedDatabase('feed', async () => { lib = await load(); });

const operator = { id: String(new Types.ObjectId()), name: 'Operator' };
let seq = 0;
const college = async (name: string, more: object = {}) => {
  await lib.Institute.create({ key: name, name, slug: name.toLowerCase().replace(/\W+/g, '-'), plan: 'pilot', status: 'active', ...more });
  lib.directory.institutes.forget();
  return name;
};
async function person(campus: string, portal: PortalId, role: Actor['role'] = 'student'): Promise<Actor> {
  const standing = { campus, batch: '2025-29', portal, course: '', department: '', years: 4, year: 2, senior: false, role };
  const user = await lib.User.create({ name: `Person ${(seq += 1)}`, email: `f${seq}@example.edu`, password: 'password123', ...standing });
  return {
    id: String(user._id), name: user.name, email: user.email, ...standing, canMentor: false, canModerate: role === 'moderator', canReadReport: false, isAdmin: role === 'admin',
    canPostReferrals: false, twoFactorEnabled: false, sid: 's',
  };
}
const write = async (by: Actor, audience: PostAudience, content = `${audience} from ${by.portal}`) =>
  lib.Post.create({ author: by.id, campus: by.campus, portal: by.portal, batch: by.batch, audience, content });
const reads = async (who: Actor, scope?: 'all' | 'college' | 'portal') =>
  (await lib.Post.find((await lib.access.feedFor(who, scope)).filter).sort({ _id: 1 }).lean()).map(({ content }) => content);
const refuses = (status: number) => (error: { status?: number }) => error.status === status;

it('people read what was written for them, and nothing else', async () => {
  const [here, there] = [await college('Feed A'), await college('Feed B')];
  const [law, engineer, stranger, farLawyer] = [await person(here, 'law'), await person(here, 'engineering'), await person(there, 'engineering'), await person(there, 'law')];
  await write(law, 'portal', 'law only');
  await write(law, 'campus', 'college only');
  await write(law, 'everyone', 'anyone');
  assert.deepEqual(await reads(law), ['law only', 'college only', 'anyone']);
  assert.deepEqual(await reads(engineer), ['college only', 'anyone']);
  // Another college never sees what was written for one field here, even in the same field.
  assert.deepEqual(await reads(stranger), ['anyone']);
  assert.deepEqual(await reads(farLawyer), ['anyone']);
  assert.deepEqual(await reads(farLawyer, 'college'), []);
  assert.deepEqual(await reads(farLawyer, 'portal'), ['anyone']);
  assert.deepEqual(await reads(stranger, 'portal'), []);
  // What cannot be read cannot be answered.
  const hidden = await lib.Post.findOne({ content: 'law only' }).lean();
  assert.equal(await lib.access.readablePost(engineer, String(hidden!._id)), null);
  assert.ok(await lib.access.readablePost(law, String(hidden!._id)));
});

it('one switch gives every college its own feed, and gives it back', async () => {
  const [here, there] = [await college('Switch A'), await college('Switch B')];
  const [one, other] = [await person(here, 'arts'), await person(there, 'arts')];
  await lib.Post.deleteMany({});
  await write(one, 'everyone', 'for all');
  await write(one, 'campus', 'for here');
  assert.deepEqual(await reads(other), ['for all']);

  await lib.reach.setFeedOpen(operator, false);
  assert.deepEqual(await reads(other), []);
  assert.deepEqual(await reads(one), ['for all', 'for here']);
  assert.equal((await lib.access.feedFor(one)).open, false);
  assert.equal(await lib.AuditLog.countDocuments({ action: 'platform.feed' }), 1);

  await lib.reach.setFeedOpen(operator, true);
  // Back as it was: what was for one college stays there.
  assert.deepEqual(await reads(other), ['for all']);
});

it('one college can keep to itself while the others share, or share while the rest do not', async () => {
  const [open, closed] = [await college('Mix Open'), await college('Mix Closed', { feed: 'college' })];
  const paused = await college('Mix Paused', { status: 'paused' });
  const [a, b, c] = [await person(open, 'law'), await person(closed, 'law'), await person(paused, 'law')];
  for (const [who, words] of [[a, 'from open'], [b, 'from closed'], [c, 'from paused']] as const) await write(who, 'everyone', words);
  const near = (posts: string[]) => posts.filter((words) => /^from/.test(words));
  assert.deepEqual(near(await reads(a)), ['from open']);
  assert.deepEqual(near(await reads(b)), ['from closed']);

  await college('Mix Still', { feed: 'open' });
  const still = await person('Mix Still', 'law');
  await lib.reach.setFeedOpen(operator, false);
  await lib.Institute.updateOne({ key: open }, { $set: { feed: 'open' } });
  lib.directory.institutes.forget();
  assert.deepEqual(near(await reads(still)), ['from open']);
  await lib.reach.setFeedOpen(operator, true);
});

it('a report goes to the college it was posted from, and three of them put a post aside', async () => {
  const [home, away] = [await college('Report Home'), await college('Report Away')];
  const author = await person(home, 'medicine');
  const post = await write(author, 'everyone', 'something nasty');
  const file = (who: Actor, target = String(post._id), parent?: string) =>
    lib.reports.fileReport(who, { targetType: parent ? 'comment' : 'post', target, parent, reason: 'harassment', detail: '' });
  const readers = await Promise.all([away, away, home, away].map((campus) => person(campus, 'medicine')));

  assert.ok(await file(readers[0]));
  assert.equal(await file(readers[0]), null);
  await file(readers[1]);
  assert.ok((await reads(readers[3])).includes('something nasty'));
  await file(readers[2]);
  assert.ok(!(await reads(readers[3])).includes('something nasty'));
  const filed = await lib.Report.find({ target: post._id }).lean();
  assert.deepEqual([...new Set(filed.map(({ campus }) => campus))], [home]);
  assert.equal((await lib.targets.REPORT_TARGETS.post.preview(filed[0]))?.held, true);

  // Once a moderator has let it stand, more reports do not take it away again.
  await lib.targets.REPORT_TARGETS.post.hold!(filed[0], false);
  await lib.Report.updateMany({ target: post._id }, { $set: { status: 'dismissed' } });
  await file(readers[3]);
  assert.ok((await reads(readers[0])).includes('something nasty'));

  // A reply is dealt with where the post is, and only by someone who can read it.
  const reply = { _id: new Types.ObjectId(), author: new Types.ObjectId(readers[0].id), content: 'also nasty', markedUseful: false, createdAt: new Date() };
  await lib.Post.updateOne({ _id: post._id }, { $push: { comments: reply } });
  await file(readers[3], String(reply._id), String(post._id));
  assert.equal((await lib.Report.findOne({ target: reply._id }).lean())?.campus, home);
  const secret = await write(author, 'campus', 'only here');
  await assert.rejects(file(readers[1], String(secret._id)), refuses(404));
  assert.equal(await lib.Report.countDocuments({ target: secret._id }), 0);
});

it('a stranger can be blocked once their words can be read, and not before', async () => {
  const [me, them] = [await person(await college('Block Here'), 'arts'), await person(await college('Block There'), 'arts')];
  await assert.rejects(lib.blocks.blockPerson(me.id, them.id), refuses(404));
  await write(them, 'everyone', 'shouting');
  await write(me, 'everyone', 'mine');
  await lib.blocks.blockPerson(me.id, them.id);
  assert.ok(!(await reads(me)).includes('shouting'));
  assert.ok(!(await reads(them)).includes('mine'));
});

it('an admin puts right what someone studies, and nobody else’s role is touched by it', async () => {
  const campus = await college('Studies');
  const [admin, student, staff] = [await person(campus, 'general', 'admin'), await person(campus, 'general'), await person(campus, 'general', 'placement_office')];
  const law = { portal: 'law', course: 'BA LLB', department: '', years: 5, year: 4 } as const;
  await lib.people.setStudies(admin, student.id, law);
  const after = await lib.User.findById(student.id).lean();
  assert.deepEqual([after!.portal, after!.course, after!.year, after!.senior, after!.role], ['law', 'BA LLB', 4, true, 'mentor']);
  assert.equal(after!.memberships[0].portal, 'law');
  assert.equal(await lib.AuditLog.countDocuments({ campus, action: 'studies.changed' }), 1);
  await assert.rejects(lib.people.setStudies(admin, staff.id, law), refuses(400));
});

it('the new college year moves everyone who is due, once', async () => {
  const campus = await college('July');
  const [second, first] = [await person(campus, 'engineering'), await person(campus, 'engineering')];
  await lib.User.updateOne({ _id: first.id }, { $set: { batch: '2026-30', year: 1, 'memberships.0.batch': '2026-30', 'memberships.0.year': 1 } });
  const july = new Date('2027-07-05T06:00:00Z');
  assert.ok((await lib.year.moveUp(july)) >= 2);
  const now = async ({ id }: Actor) => { const user = await lib.User.findById(id).lean(); return [user!.year, user!.senior, user!.role, user!.memberships[0].year]; };
  assert.deepEqual(await now(second), [3, true, 'mentor', 3]);
  assert.deepEqual(await now(first), [2, false, 'student', 2]);
  assert.equal(await lib.year.moveUp(july), 0);
});
