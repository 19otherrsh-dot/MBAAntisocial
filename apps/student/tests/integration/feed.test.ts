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
  service: await import('@/lib/feed/service'),
  discussion: await import('@campus/core/feed/discussion'),
  replies: await import('@campus/core/models/Discussion'),
  lifecycle: await import('@campus/core/account/lifecycle'),
  reports: await import('@/lib/moderation/file'),
  targets: await import('@/lib/moderation/targets'),
  decide: await import('@/lib/moderation/decide'),
  queue: await import('@/lib/moderation/queue'),
  hidings: await import('@campus/core/moderation/hidings'),
  Hiding: (await import('@campus/core/models/Hiding')).default,
  Whisper: (await import('@campus/core/models/Whisper')).default,
  Notification: (await import('@campus/core/models/Notification')).default,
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
  (await lib.Post.find({ $or: (await lib.access.feedFor(who, scope)).parts }).sort({ _id: 1 }).lean()).map(({ content }) => content);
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
  const reply = await lib.discussion.addReply(post, readers[0].id, 'also nasty');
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

it('reactions and replies are counted right, however they arrive', async () => {
  const campus = await college('Discuss');
  const [asker, helper, other] = [await person(campus, 'arts'), await person(campus, 'arts'), await person(campus, 'arts')];
  const post = await write(asker, 'campus', 'a question');
  const id = String(post._id);
  // Two taps at the same moment are one reaction, and one more takes it back.
  await Promise.all([lib.discussion.toggleReaction(id, helper.id, 'useful'), lib.discussion.toggleReaction(id, other.id, 'useful')]);
  assert.deepEqual(await lib.service.react(asker, id, 'funny'), { reaction: 'funny', active: true, count: 1 });
  assert.deepEqual(await lib.service.react(helper, id, 'useful'), { reaction: 'useful', active: false, count: 1 });

  const { reply } = await lib.service.reply(helper, id, 'the answer');
  await lib.service.reply(other, id, 'not the answer');
  await assert.rejects(lib.service.markUseful(helper, id, reply._id), refuses(403));
  await lib.service.markUseful(asker, id, reply._id);
  const page = await lib.service.readFeed(asker, { scope: 'college', category: 'all', limit: 20 });
  const [shown] = page.posts.filter((each) => each._id === id);
  assert.deepEqual([shown.commentCount, shown.reactions.useful, shown.myReactions.funny, shown.myReactions.useful, shown.answer?.content], [2, 1, true, false, 'the answer']);
  assert.ok(!JSON.stringify(page).includes('memberships'));

  // Someone blocked is neither shown nor counted.
  await lib.blocks.blockPerson(asker.id, other.id);
  const [after] = (await lib.service.readFeed(asker, { scope: 'college', category: 'all', limit: 20 })).posts.filter((each) => each._id === id);
  assert.equal(after.commentCount, 1);
  assert.deepEqual((await lib.service.readReplies(asker, id)).replies.map(({ content }) => content), ['the answer']);

  // Leaving takes someone's words and reactions along, and the numbers follow.
  assert.equal(((await lib.lifecycle.exportAccount(helper.id)) as { postReplies: unknown[] }).postReplies.length, 1);
  await lib.lifecycle.deleteAccount(helper.id);
  const left = await lib.Post.findById(id).lean();
  assert.equal(left!.commentCount, 1);
  await lib.lifecycle.deleteAccount(asker.id);
  assert.equal(await lib.replies.PostReply.countDocuments({ post: post._id }), 0);
  assert.equal(await lib.replies.PostReaction.countDocuments({ post: post._id }), 0);
});

it('a long conversation and a long feed come a part at a time, with nothing twice', async () => {
  const campus = await college('Long');
  const [asker, helper] = [await person(campus, 'arts'), await person(campus, 'arts')];
  const post = await write(asker, 'campus', 'long one');
  for (let i = 0; i < 25; i += 1) {
    await lib.replies.PostReply.create({ post: post._id, campus, author: helper.id, content: `reply ${i}`, createdAt: new Date(Date.now() + i * 1000) });
    await lib.Post.create({ author: asker.id, campus, portal: 'arts', audience: 'campus', content: `post ${i}`, createdAt: new Date(Date.now() - (i + 1) * 60_000) });
  }
  const first = await lib.service.readReplies(asker, String(post._id));
  const rest = await lib.service.readReplies(asker, String(post._id), first.replies.at(-1)!.createdAt);
  assert.deepEqual([first.more, rest.more, first.replies.length + rest.replies.length], [true, false, 25]);
  const top = await lib.service.readFeed(asker, { scope: 'college', category: 'all', limit: 20 });
  const older = await lib.service.readFeed(asker, { scope: 'college', category: 'all', limit: 20, before: top.posts.at(-1)!.createdAt });
  assert.deepEqual([top.more, older.more, new Set([...top.posts, ...older.posts].map(({ _id }) => _id)).size], [true, false, 26]);
});

it('one decision settles everything people reported about the same thing, and only once', async () => {
  const campus = await college('Moderated');
  const [author, moderator, other, ...readers] = [await person(campus, 'law'), await person(campus, 'law', 'moderator'), await person(campus, 'law', 'moderator'), ...(await Promise.all([1, 2, 3].map(() => person(campus, 'law'))))];
  const post = await lib.Post.create({ campus, portal: 'law', author: author.id, batch: '2025-29', audience: 'campus', content: 'Buy my notes' });
  for (const [i, reader] of readers.entries()) await lib.reports.fileReport(reader, { targetType: 'post', target: String(post._id), reason: 'spam', detail: i === 0 ? 'Every day.' : '' });
  const page = { page: 1, limit: 20 };

  const { reports } = await lib.queue.openCases(campus, page);
  assert.equal(reports.length, 1, 'there once, however many said so');
  assert.deepEqual([reports[0].count, reports[0].reports.length, reports[0].preview.text, reports[0].preview.held], [3, 3, 'Buy my notes', true]);
  assert.ok(reports[0].reports.some(({ detail }) => detail === 'Every day.'));
  assert.equal(await lib.queue.casesWaiting(campus), 1);

  // Two moderators at the same moment: one decides, the other is told so.
  const both = await Promise.allSettled([lib.decide.decide(moderator, reports[0]._id, 'hide_content', 'An advert'), lib.decide.decide(other, reports[0]._id, 'dismiss', '')]);
  assert.equal(both.filter(({ status }) => status === 'fulfilled').length, 1);
  assert.equal(await lib.queue.casesWaiting(campus), 0);
  assert.equal(await lib.Report.countDocuments({ campus, status: 'open' }), 0);
  assert.equal(await lib.Notification.countDocuments({ user: { $in: readers.map(({ id }) => id) }, kind: 'moderation_action' }), 3, 'everyone who reported it hears back');
  const { decided } = await lib.queue.decidedCases(campus, page);
  assert.equal(decided.length, 1, 'one decision, not three');
});

it('what was hidden by mistake can be put back, and stays', async () => {
  const campus = await college('Put back');
  const [author, moderator, ...readers] = [await person(campus, 'law'), await person(campus, 'law', 'moderator'), ...(await Promise.all([1, 2, 3, 4, 5, 6].map(() => person(campus, 'law'))))];
  const post = await lib.Post.create({ campus, portal: 'law', author: author.id, batch: '2025-29', audience: 'campus', content: 'A fair point, badly put' });
  const report = (who: Actor) => lib.reports.fileReport(who, { targetType: 'post', target: String(post._id), reason: 'other', detail: '' });
  const seen = async () => Boolean(await lib.access.readablePost(readers[0], String(post._id)));
  const filed = (await report(readers[0]))!;
  for (const reader of readers.slice(1, 3)) await report(reader);
  assert.equal(await seen(), false, 'put aside by three');
  await lib.decide.decide(moderator, filed._id, 'hide_content', 'Too harsh');
  assert.equal(await seen(), false);

  // Only by the moderators of that college.
  const elsewhere = await person(await college('Put back elsewhere'), 'law', 'moderator');
  await assert.rejects(lib.decide.putBack(elsewhere, filed._id, ''), /does not exist/);
  const [item] = (await lib.queue.decidedCases(campus, { page: 1, limit: 20 })).decided;
  assert.deepEqual([item.decision, item.note, item.by, item.canPutBack, item.undone], ['hide_content', 'Too harsh', moderator.name, true, null]);
  await lib.decide.putBack(moderator, item._id, '');
  assert.equal(await seen(), true);
  assert.equal(await lib.AuditLog.countDocuments({ campus, action: 'content.restored', targetId: String(post._id) }), 1);
  await assert.rejects(lib.decide.putBack(moderator, item._id, ''), /nothing here to put back/);
  const [after] = (await lib.queue.decidedCases(campus, { page: 1, limit: 20 })).decided;
  assert.deepEqual([after.canPutBack, after.undone?.by], [false, moderator.name]);

  // Three more do not take it away again. They are heard, and a moderator looks once more.
  for (const reader of readers.slice(3)) await report(reader);
  assert.equal(await seen(), true);
  assert.equal(await lib.queue.casesWaiting(campus), 1);
});

it('an anonymous review can be judged without saying who wrote it, and a person is not hidden but suspended', async () => {
  const campus = await college('Judged');
  const [author, moderator, reader] = [await person(campus, 'law'), await person(campus, 'law', 'moderator'), await person(campus, 'law')];
  const whisper = await lib.Whisper.create({ campus, author: author.id, targetType: 'professor', targetName: 'Prof. Example', content: 'Talks over people', rating: 2, difficulty: 3, workload: 3 });
  await lib.reports.fileReport(reader, { targetType: 'whisper', target: String(whisper._id), reason: 'harassment', detail: '' });
  const about = (await lib.reports.fileReport(reader, { targetType: 'user', target: author.id, reason: 'harassment', detail: '' }))!;
  const { reports } = await lib.queue.openCases(campus, { page: 1, limit: 20 });
  const review = reports.find(({ targetType }) => targetType === 'whisper')!;
  assert.doesNotMatch(JSON.stringify(review), new RegExp(`${author.name}|${author.id}`));
  await assert.rejects(lib.decide.decide(moderator, about._id, 'hide_content', ''), /nothing here to hide/);
  await assert.rejects(lib.decide.decide(moderator, about._id, 'suspend_user', ''), /Some fields need fixing/);
  assert.equal((await lib.Report.findById(about._id).lean())!.status, 'open', 'a refusal leaves it waiting');
  await lib.decide.decide(moderator, about._id, 'suspend_user', 'Kept writing after being asked to stop');
  const [{ canPutBack }] = (await lib.queue.decidedCases(campus, { page: 1, limit: 20 })).decided;
  assert.equal(canPutBack, false, 'an account is restored by an admin, under People');
});

it('whoever wrote it is told that it was hidden, but not by whom, and can ask once for a second look', async () => {
  const campus = await college('Second look');
  const [author, reporter, stranger, first, second] = [await person(campus, 'law'), await person(campus, 'law'), await person(campus, 'law'), await person(campus, 'law', 'moderator'), await person(campus, 'law', 'moderator')];
  const { HIDEABLE } = lib.decide;
  const post = await lib.Post.create({ campus, portal: 'law', author: author.id, batch: '2025-29', audience: 'campus', content: 'The moot was badly run' });
  const hide = async (message = '') => {
    const filed = (await lib.reports.fileReport(await person(campus, 'law'), { targetType: 'post', target: String(post._id), reason: 'harassment', detail: 'It is about me' }))!;
    await lib.decide.decide(first, filed._id, 'hide_content', 'Between us: he always does this', message);
  };
  await lib.reports.fileReport(reporter, { targetType: 'post', target: String(post._id), reason: 'harassment', detail: 'It is about me' });
  await hide('Say what went wrong, and leave the names out.');

  const heard = async () => (await lib.Notification.find({ user: author.id }).sort({ _id: 1 }).lean()).map(({ title, body, href }) => ({ title, body, href }));
  const [notice] = await heard();
  assert.equal(notice.title, 'Your post was hidden');
  assert.match(notice.body, /^Harassment or abuse\./);
  const id = notice.href.split('/').at(-1)!;
  const own = await lib.hidings.ownHiding(HIDEABLE, author, id);
  assert.deepEqual([own.text, own.reason, own.message, own.canAsk], ['The moot was badly run', 'Harassment or abuse', 'Say what went wrong, and leave the names out.', true]);
  // Nothing they get says who reported it, who decided, or what moderators tell each other.
  const everything = JSON.stringify([await heard(), own]);
  for (const secret of [reporter.name, reporter.id, first.name, first.id, 'It is about me', 'Between us']) assert.ok(!everything.includes(secret), secret);
  await assert.rejects(lib.hidings.ownHiding(HIDEABLE, stranger, id), /nothing here for you/);
  await assert.rejects(lib.hidings.askAgain(HIDEABLE, stranger, id, 'Let me see it please'), /asked already/);

  await lib.hidings.askAgain(HIDEABLE, author, id, 'It names nobody, and it is true');
  await assert.rejects(lib.hidings.askAgain(HIDEABLE, author, id, 'And another thing'), /asked already/);
  assert.equal(await lib.hidings.looksWaiting(campus, 'student'), 1);
  const [look] = await lib.hidings.waitingLooks(HIDEABLE, second);
  assert.deepEqual([look.why, look.author, look.hiddenBy, look.yours], ['It names nobody, and it is true', author.name, first.name, false]);
  assert.equal((await lib.hidings.waitingLooks(HIDEABLE, first))[0].yours, true);
  assert.equal((await lib.hidings.waitingLooks(HIDEABLE, { ...second, campus: 'Another' })).length, 0);

  // Two answers at once: one counts.
  const both = await Promise.allSettled([lib.hidings.answerLook(HIDEABLE, second, id, true, ''), lib.hidings.answerLook(HIDEABLE, first, id, true, '')]);
  assert.equal(both.filter(({ status }) => status === 'fulfilled').length, 1);
  assert.equal(await lib.hidings.looksWaiting(campus, 'student'), 0);
  assert.equal((await heard()).at(-1)!.title, 'Your post is back');
  assert.ok(await lib.access.readablePost(stranger, String(post._id)));
  // Hidden once more, it is a new decision, which they may ask about once more. This time it stands.
  await hide();
  const again = (await heard()).at(-1)!.href.split('/').at(-1)!;
  assert.notEqual(again, id);
  await lib.hidings.askAgain(HIDEABLE, author, again, 'I still think it is fair');
  await lib.hidings.answerLook(HIDEABLE, second, again, false, 'It could be read as naming someone.');
  const final = await lib.hidings.ownHiding(HIDEABLE, author, again);
  assert.deepEqual([final.stands?.message, final.canAsk, final.waiting, final.backAt], ['It could be read as naming someone.', false, false, null]);
  assert.ok(!JSON.stringify(final).includes(second.name));
  // A moderator can still change their mind, and that is told too.
  const settled = (await lib.queue.decidedCases(campus, { page: 1, limit: 20 })).decided.find(({ canPutBack }) => canPutBack)!;
  await lib.decide.putBack(first, settled._id, '');
  assert.equal((await heard()).at(-1)!.title, 'Your post is back');
});

it('a review without a name stays without one, a deleted post asks nobody for anything, and it all goes with the account', async () => {
  const campus = await college('Second look, no name');
  const [author, reader, moderator] = [await person(campus, 'law'), await person(campus, 'law'), await person(campus, 'law', 'moderator')];
  const { HIDEABLE } = lib.decide;
  const hidden = async (targetType: 'whisper' | 'post', target: unknown) => {
    const filed = (await lib.reports.fileReport(reader, { targetType, target: String(target), reason: 'other', detail: '' }))!;
    await lib.decide.decide(moderator, filed._id, 'hide_content', '');
    const id = String((await lib.Hiding.findOne({ target: new Types.ObjectId(String(target)) }).lean())!._id);
    await lib.hidings.askAgain(HIDEABLE, author, id, 'Please look at it again');
    return id;
  };
  const whisper = await lib.Whisper.create({ campus, author: author.id, targetType: 'professor', targetName: 'Prof. Example', content: 'Talks over people', rating: 2, difficulty: 3, workload: 3 });
  await hidden('whisper', whisper._id);
  const looks = await lib.hidings.waitingLooks(HIDEABLE, moderator);
  assert.equal(looks[0].author, null);
  assert.doesNotMatch(JSON.stringify(looks), new RegExp(`${author.name}"|${author.id}`));

  const post = await lib.Post.create({ campus, portal: 'law', author: author.id, batch: '2025-29', audience: 'campus', content: 'Never mind' });
  await hidden('post', post._id);
  await lib.Post.deleteOne({ _id: post._id });
  assert.deepEqual((await lib.hidings.waitingLooks(HIDEABLE, moderator)).map(({ thing }) => thing), ['review']);
  assert.equal(await lib.hidings.looksWaiting(campus, 'student'), 1, 'and it is not counted either');

  assert.equal(((await lib.lifecycle.exportAccount(author.id)) as unknown as { hiddenByModerators: unknown[] }).hiddenByModerators.length, 2);
  await lib.lifecycle.deleteAccount(author.id);
  assert.equal(await lib.Hiding.countDocuments({ author: new Types.ObjectId(author.id) }), 0);
});
