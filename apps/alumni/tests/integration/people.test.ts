/** What members can see of each other: the directory, the feed, chapters, and leaving. */
import assert from 'node:assert/strict';
import { Types } from 'mongoose';
import { isolatedDatabase, it } from '@campus/core/testing/db';
import { rowsLookedAt } from '@campus/core/testing/whole-reads';
import type { Member } from '@/lib/member';
import { helpers, load, status, type Lib } from './support';

let lib: Lib;
isolatedDatabase('alumni-people', async () => { lib = await load(); });
const { college, office, alum } = helpers(() => lib);
const page = { page: 1, limit: 50 };
const search = async (as: Member, query = {}) => (await lib.directory.searchDirectory(as, { ...page, ...query })).people;

it('a hidden phone, email or employer cannot be read, searched for, or filtered by', async () => {
  const campus = await college('People A');
  const secret = { phone: '9998887776', employer: 'Hushcorp', jobTitle: 'Whisperer' };
  const shy = await alum(campus, 2015, { ...secret, name: 'Shy Person', visibility: { email: 'me', phone: 'me', employer: 'me' } });
  const batchOnly = await alum(campus, 2015, { ...secret, name: 'Batch Person', visibility: { email: 'batch', phone: 'batch', employer: 'batch' } });
  const mate = await alum(campus, 2015);
  const other = await alum(campus, 2016);
  const staff = await lib.member.memberOf(await office(campus));

  const seenBy = async (as: Member, who: Member) => JSON.stringify([
    await search(as), await lib.directory.personPage(as, who.actor.id), await lib.directory.directoryOptions(as), await search(as, { q: 'Person' }),
  ]);
  for (const as of [mate, other, staff]) {
    const seen = (await search(as)).find((person) => person.id === shy.actor.id)!;
    assert.deepEqual([seen.phone, seen.email, seen.employer, seen.jobTitle], [undefined, undefined, undefined, undefined]);
    assert.equal((await lib.directory.personPage(as, shy.actor.id)).phone, undefined);
  }
  for (const as of [other, staff]) {
    const everything = (await seenBy(as, shy)) + (await seenBy(as, batchOnly));
    for (const value of [...Object.values(secret), shy.actor.email, batchOnly.actor.email]) assert.ok(!everything.includes(value), value);
    // Finding nobody is the point: a match would give the employer away.
    for (const query of [{ q: 'hushcorp' }, { q: 'Whisperer' }, { q: 'Shy Hushcorp' }, { employer: 'Hush' }, { q: '9998887776' }]) assert.equal((await search(as, query)).length, 0, JSON.stringify(query));
  }
  assert.deepEqual((await search(mate, { q: 'hushcorp' })).map((person) => person.name), ['Batch Person']);
  const open = (await search(mate, { q: 'Batch Person' }))[0];
  assert.deepEqual([open.phone, open.email, open.employer], [secret.phone, batchOnly.actor.email, 'Hushcorp']);
  assert.deepEqual((await search(shy, { employer: 'hush' })).length, 2, 'people can find themselves');
});

it('people are found by the beginnings of words, by what is true of them now', async () => {
  const campus = await college('People Words');
  const will = await alum(campus, 2015, { name: 'Will Fernandes', city: 'Pune', employer: 'Acme Paints', jobTitle: 'Head of pricing' });
  const mate = await alum(campus, 2016, { name: 'José Thomas', city: 'Chennai' });
  const found = async (q: string) => (await search(mate, { q })).map(({ name }) => name).sort();
  const profileOf = async (who: Member) => (await lib.member.memberOf({ ...who.actor, name: (await lib.User.findById(who.actor.id).lean())!.name }));

  for (const q of ['will', 'fern', 'pun', 'acme pric', 'WILL pune acme']) assert.deepEqual(await found(q), ['Will Fernandes'], q);
  assert.deepEqual(await found('jose'), ['José Thomas'], 'an accent nobody types');
  assert.deepEqual(await found('nandes'), [], 'the middle of a word is not a beginning');
  assert.deepEqual([(await found('w')).length, await found('?!')], [2, []], 'one letter is not a search yet');

  await lib.profile.updateProfile(await profileOf(will), { employer: 'Zenith Foods', city: 'Kochi' });
  assert.deepEqual([await found('acme'), await found('pune'), await found('zenith kochi')], [[], [], ['Will Fernandes']]);
  await lib.profile.updateProfile(await profileOf(will), { name: 'William Lobo' });
  assert.deepEqual([await found('fernandes'), await found('lobo zenith')], [[], ['William Lobo']]);
  await lib.profile.updateProfile(await profileOf(will), { visibility: { email: 'me', phone: 'me', employer: 'me' } });
  assert.deepEqual([await found('zenith'), await found('lobo')], [[], ['William Lobo']], 'hidden from search the moment it is hidden');
  // What they are found by would say what they hide.
  const everything = JSON.stringify([await search(mate), await lib.directory.personPage(mate, will.actor.id), await lib.profile.ownProfile(await profileOf(will))]);
  assert.doesNotMatch(everything, /ords"/);
});

it('a page of a large directory reads a page, and the total is right', async () => {
  const campus = await college('People Many');
  const me = await alum(campus, 2015, { name: 'Zz Me' });
  const gone = await alum(campus, 2015, { name: 'Aa Suspended' });
  await lib.User.updateOne({ _id: gone.actor.id, 'memberships.campus': campus }, { $set: { 'memberships.$.suspendedAt': new Date() } });
  const many = Array.from({ length: 1_000 }, (_, i) => ({ campus, user: new Types.ObjectId(), name: `Person ${String(i).padStart(4, '0')}`, gradYear: 2015, listed: true, joinedVia: 'link', words: ['person', String(i).padStart(4, '0')], workWords: [] }));
  await lib.Profile.insertMany(many);
  let total = 0;
  const looked = await rowsLookedAt('alumniprofiles', async () => { total = (await lib.directory.searchDirectory(me, { page: 1, limit: 24 })).pagination.total; });
  assert.equal(total, 1_001, 'everyone but the suspended one');
  assert.ok(looked <= 60, `${looked} profiles were read to show 24`);
  const few = await rowsLookedAt('alumniprofiles', async () => { total = (await lib.directory.searchDirectory(me, { page: 1, limit: 24, q: 'person 0042' })).pagination.total; });
  assert.equal(total, 1);
  assert.ok(few <= 10, `${few} profiles were read to find one`);
});

it('a page of a busy feed reads a page, whoever is reading', async () => {
  const campus = await college('People Busy');
  const reader = await alum(campus, 2015);
  const writer = await alum(campus, 2016);
  const at = (i: number) => new Date(Date.now() - i * 60_000);
  const audiences = ['college', 'batch:2015', 'batch:2016'];
  await lib.Post.insertMany(Array.from({ length: 1_200 }, (_, i) => ({ campus, author: i % 40 === 0 ? reader.actor.id : writer.actor.id, text: `Post ${i}`, audience: audiences[i % 3], createdAt: at(i) })));
  let feed: Awaited<ReturnType<Lib['feed']['readFeed']>> | undefined;
  const looked = await rowsLookedAt('alumniposts', async () => { feed = await lib.feed.readFeed(reader, {}); });
  // Everything but the other batch's, which is there only when they wrote it.
  const expected = Array.from({ length: 1_200 }, (_, i) => i).filter((i) => i % 3 !== 2 || i % 40 === 0).slice(0, 20).map((i) => `Post ${i}`);
  assert.deepEqual(feed!.posts.map(({ text }) => text), expected);
  assert.ok(looked <= 40, `${looked} posts were read to show 20`);
  const older = await lib.feed.readFeed(reader, { before: feed!.posts.at(-1)!.at });
  assert.equal(older.posts.length, 20);
  assert.ok(older.posts.every(({ text }) => !expected.includes(text)));
});

it('people who did not agree to be listed, or are suspended, are not in the directory', async () => {
  const campus = await college('People B');
  const me = await alum(campus, 2015);
  const unlisted = await alum(campus, 2015, { listed: false });
  const suspended = await alum(campus, 2015);
  await lib.User.updateOne({ _id: suspended.actor.id, 'memberships.campus': campus }, { $set: { 'memberships.$.suspendedAt': new Date() } });
  assert.deepEqual((await search(me)).map((person) => person.id), [me.actor.id]);
  for (const hidden of [unlisted, suspended]) await assert.rejects(lib.directory.personPage(me, hidden.actor.id), status(404));
  assert.equal((await lib.directory.personPage(unlisted, unlisted.actor.id)).isMe, true);

  await lib.profile.setChoice(unlisted, 'directory', true);
  await lib.profile.setChoice(unlisted, 'directory', true);
  assert.equal((await search(me)).length, 2);
  assert.equal(await lib.Consent.countDocuments({ user: unlisted.actor.id }), 1, 'the same answer twice is recorded once');
  await assert.rejects(lib.Consent.updateOne({}, { $set: { granted: false } }), /append-only/);
});

it('nothing crosses from one college to another', async () => {
  const [a, b] = [await college('People C'), await college('People D')];
  const ours = await alum(a, 2015, { name: 'Ours' });
  const theirs = await alum(b, 2015, { name: 'Theirs' });
  const { id: chapter } = await lib.chapters.createChapter(await office(b), { name: 'Pune', kind: 'city', about: '' });
  const post = await lib.feed.createPost(theirs, { text: 'For our college', link: '', audience: 'college', official: false });

  assert.deepEqual((await search(ours)).map((person) => person.name), ['Ours']);
  await assert.rejects(lib.directory.personPage(ours, theirs.actor.id), status(404));
  await assert.rejects(lib.chapters.setChapter(ours, chapter, true), status(404));
  assert.deepEqual(await lib.chapters.listChapters(ours), []);
  assert.deepEqual((await lib.feed.readFeed(ours, {})).posts, []);
  for (const act of [() => lib.feed.likePost(ours, post.id, true), () => lib.feed.replyTo(ours, post.id, 'hi'), () => lib.feed.removePost(ours, post.id)]) await assert.rejects(act(), status(404));
  await lib.feed.reportPost(ours, post.id, 'spam');
  assert.equal((await lib.Post.findById(post.id).lean())!.reports.length, 0);

  const officeA = await office(a);
  const row = (await lib.records.searchRecords(b, page)).records[0];
  assert.deepEqual((await lib.records.searchRecords(a, page)).records.map((record) => record.name), ['Ours']);
  await assert.rejects(lib.records.deleteRecord(officeA, row.id), status(404));
  await assert.rejects(lib.records.copyLink(officeA, row.id), status(404));
  await assert.rejects(lib.reports.decidePost(officeA, post.id, 'hide'), status(404));
  await assert.rejects(lib.chapters.archiveChapter(officeA, chapter), status(404));
});

it('batch and chapter posts reach that group only, and the office reads what is reported', async () => {
  const campus = await college('People E');
  const by = await office(campus);
  const staff = await lib.member.memberOf(by);
  const [author, mate, other] = [await alum(campus, 2015), await alum(campus, 2015), await alum(campus, 2016)];
  const { id: chapter } = await lib.chapters.createChapter(by, { name: 'Pune', kind: 'city', about: '' });
  await lib.chapters.setChapter(other, chapter, true);
  const joined = await lib.member.memberOf(other.actor);

  const batch = await lib.feed.createPost(author, { text: 'Batch only', link: '', audience: 'batch:2015', official: false });
  await lib.feed.createPost(staff, { text: 'Pune meets', link: '', audience: `chapter:${chapter}`, official: true });
  const texts = async (as: Member, query = {}) => (await lib.feed.readFeed(as, query)).posts.map((post) => post.text);
  assert.deepEqual(await texts(mate), ['Batch only']);
  assert.deepEqual(await texts(joined), ['Pune meets']);
  assert.deepEqual(await texts(joined, { audience: 'batch:2015' }), [], 'asking for a group is not joining it');
  assert.deepEqual(await texts(staff), ['Pune meets']);
  assert.equal((await lib.feed.readFeed(joined, {})).posts[0].author.name, campus);
  await assert.rejects(lib.feed.replyTo(joined, batch.id, 'hi'), status(404));
  await assert.rejects(lib.feed.createPost(other, { text: 'x', link: '', audience: 'batch:2015', official: false }), status(403));
  await assert.rejects(lib.feed.createPost(author, { text: 'x', link: '', audience: 'college', official: true }), status(403));

  const replied = await lib.feed.replyTo(mate, batch.id, 'See you there');
  assert.equal(replied.replies.length, 1);
  assert.equal((await lib.feed.removeReply(author, batch.id, replied.replies[0].id)).replies.length, 1, 'only its writer removes a reply');
  await lib.feed.reportPost(mate, batch.id, 'not ok');
  await lib.feed.reportPost(mate, batch.id, 'not ok');
  const [reported] = await lib.reports.reportedPosts(campus);
  assert.deepEqual([reported.text, reported.reports.length], ['Batch only', 1]);
  await lib.reports.decidePost(by, batch.id, 'hide');
  assert.deepEqual(await texts(mate), []);
});

it('changing a name reaches the directory, and other people’s choices are untouched', async () => {
  const campus = await college('People F');
  const me = await alum(campus, 2015, { visibility: { phone: 'batch' } });
  await lib.profile.updateProfile(me, { name: 'New Name', visibility: { email: 'alumni' } as never });
  assert.deepEqual((await search(me)).map((person) => person.name), ['New Name']);
  assert.deepEqual((await lib.Profile.findOne({ user: me.actor.id }).lean())!.visibility, { email: 'alumni', phone: 'batch', employer: 'alumni' });
});

it('someone can take everything with them, and leaving removes them without erasing the college’s record', async () => {
  const campus = await college('People G');
  const [me, mate] = [await alum(campus, 2015, { phone: '9998887776' }), await alum(campus, 2015)];
  await lib.profile.setChoice(me, 'college_email', true);
  await lib.feed.createPost(me, { text: 'My post', link: '', audience: 'college', official: false });
  const theirs = await lib.feed.createPost(mate, { text: 'Their post', link: '', audience: 'college', official: false });
  await lib.feed.replyTo(me, theirs.id, 'My reply');
  await lib.feed.likePost(me, theirs.id, true);

  const copy = JSON.stringify(await lib.lifecycle.exportAccount(me.actor.id));
  for (const part of ['9998887776', 'My post', 'My reply', 'college_email', me.actor.email]) assert.ok(copy.includes(part), part);
  assert.ok(!copy.includes(mate.actor.email), 'nobody else’s details are in it');

  await lib.lifecycle.deleteAccount(me.actor.id, { askColleges: true });
  const { actor: { id, email } } = me;
  assert.equal(await lib.User.countDocuments({ _id: id }), 0);
  assert.equal(await lib.Profile.countDocuments({ user: id }), 0);
  const kept = (await lib.Post.findById(theirs.id).lean())!;
  assert.deepEqual([kept.replies.length, kept.likes.length, await lib.Post.countDocuments({ author: id })], [0, 0, 0]);
  const record = (await lib.Record.findOne({ campus, email }).lean())!;
  assert.deepEqual([record.claimedBy, Boolean(record.erasureRequestedAt)], [undefined, true]);
  assert.equal((await lib.mail.MailSuppression.findOne({ campus, email }).lean())!.reason, 'left');
  const by = await office(campus);
  await assert.rejects(lib.records.copyLink(by, String(record._id)), status(409));
  await lib.records.deleteRecord(by, String(record._id));
  assert.equal((await lib.Audit.findOne({ campus, action: 'record.deleted' }).lean())!.targetLabel, '', 'nor does the log name them');
});

it('an address someone never confirmed gives them nothing about its real owner', async () => {
  const campus = await college('People H');
  const email = 'real-owner@x.edu';
  await lib.JoinRequest.create({ campus, name: 'Real Owner', email, gradYear: 2015, note: 'Hostel 4, room 12' });
  const impostor = await lib.User.create({ name: 'Impostor', email, password: 'password1234', campus, batch: '2013-15', year: 2, role: 'student' });

  assert.ok(!JSON.stringify(await lib.lifecycle.exportAccount(String(impostor._id))).includes('Hostel 4'));
  await lib.lifecycle.deleteAccount(String(impostor._id));
  assert.equal(await lib.JoinRequest.countDocuments({ email }), 1, 'nor can they withdraw it');
});

it('people with a block between them are gone from each other’s directory and feed, but not from anyone else’s', async () => {
  const campus = await college('People Block');
  const [one, other, bystander] = [await alum(campus, 2015, { name: 'One' }), await alum(campus, 2015, { name: 'Other' }), await alum(campus, 2015, { name: 'Bystander' })];
  const post = (as: Member, text: string) => lib.feed.createPost(as, { text, link: '', audience: 'college', official: false });
  const theirs = await post(other, 'From the other');
  const shared = await post(bystander, 'From a bystander');
  await lib.feed.replyTo(other, shared.id, 'A reply from the other');
  await lib.feed.createPost(await lib.member.memberOf(await office(campus)), { text: 'From the college', link: '', audience: 'college', official: true });

  await lib.blocks.blockPerson(one.actor.id, other.actor.id);
  const read = async (as: Member) => (await lib.feed.readFeed(as, {})).posts.map(({ text, replies }) => [text, replies.length]);
  assert.deepEqual(await read(one), [['From the college', 0], ['From a bystander', 0]]);
  assert.deepEqual(await read(bystander), [['From the college', 0], ['From a bystander', 1], ['From the other', 0]]);
  await assert.rejects(lib.feed.replyTo(one, theirs.id, 'Hello'), status(404));
  for (const [as, who] of [[one, other], [other, one]] as const) {
    assert.ok(!(await search(as)).some((person) => person.id === who.actor.id));
    await assert.rejects(lib.directory.personPage(as, who.actor.id), status(404));
  }
  assert.equal((await search(bystander)).length, 3);
});

it('what the office decides about a post holds, can be undone, and can be about one reply', async () => {
  const campus = await college('People Decided');
  const [author, rude, ...readers] = await Promise.all([1, 2, 3, 4, 5].map(() => alum(campus, 2015)));
  const by = await office(campus);
  const post = await lib.feed.createPost(author, { text: 'Who is coming in March?', link: '', audience: 'college', official: false });
  await lib.feed.replyTo(readers[0], post.id, 'I am');
  await lib.feed.replyTo(rude, post.id, 'Nobody wants you there');
  const report = () => Promise.all(readers.map((reader) => lib.feed.reportPost(reader, post.id, 'The second reply')));
  const seen = async () => (await lib.feed.readFeed(readers[0], {})).posts.find(({ id }) => id === post.id);

  await report();
  assert.equal(await seen(), undefined, 'three reports put it aside');
  const [waiting] = await lib.reports.reportedPosts(campus);
  assert.deepEqual([waiting.hidden, waiting.hiddenBy, waiting.reports.length], [true, null, 3]);

  // The reply was the trouble, and the post was not.
  await lib.reports.decideReply(by, post.id, waiting.replies.find(({ text }) => /Nobody/.test(text))!.id, true);
  await lib.reports.decidePost(by, post.id, 'keep');
  assert.deepEqual([(await seen())!.replies.map(({ text }) => text), (await seen())!.replyCount], [['I am'], 1]);
  assert.deepEqual((await lib.feed.readPost(readers[1], post.id)).replies.length, 1, 'nor on a page of its own');
  assert.equal((await lib.feed.likePost(readers[1], post.id, true)).replies.length, 1, 'nor after doing something to the post');

  // Looked at once, it takes the office and not three members to hide it.
  await report();
  assert.ok(await seen());
  assert.equal((await lib.reports.reportedPosts(campus)).length, 1, 'but the office hears of it');
  await lib.reports.decidePost(by, post.id, 'hide');
  assert.equal(await seen(), undefined);
  assert.equal((await lib.reports.reportedPosts(campus)).length, 0);
  await assert.rejects(lib.reports.decidePost(by, post.id, 'keep'), status(404));

  const [hidden] = await lib.reports.hiddenPosts(campus);
  assert.deepEqual([hidden.id, hidden.hiddenBy, hidden.reports.length], [post.id, by.name, 3], 'with who, and why');
  await assert.rejects(lib.reports.decidePost(await office(await college('People Decided Elsewhere')), post.id, 'put_back'), status(404));
  await lib.reports.decidePost(by, post.id, 'put_back');
  await lib.reports.decideReply(by, post.id, hidden.replies.find((reply) => reply.hidden)!.id, false);
  assert.equal((await seen())!.replies.length, 2);
  assert.deepEqual(await lib.reports.hiddenPosts(campus), []);
  // With nothing reported and nothing hidden, it is no longer the office's to touch.
  await assert.rejects(lib.reports.decideReply(by, post.id, hidden.replies[0].id, true), status(404));
  assert.equal(await lib.Audit.countDocuments({ campus, action: 'content.restored' }), 2);
});

it('an alum is told when the office hides their post or one reply, without the reasons people gave, and can ask again', async () => {
  const campus = await college('People Told');
  const [author, replier, reporter] = await Promise.all([1, 2, 3].map(() => alum(campus, 2015)));
  const by = await office(campus);
  const { HIDEABLE } = lib.reports;
  const post = await lib.feed.createPost(author, { text: 'My firm is hiring', link: '', audience: 'college', official: false });
  await lib.feed.replyTo(replier, post.id, 'Nobody should work there');
  await lib.feed.reportPost(reporter, post.id, 'I was let go from there, and he knows it');
  const [{ replies }] = await lib.reports.reportedPosts(campus);
  await lib.reports.decideReply(by, post.id, replies[0].id, true, 'Tell him in private.');
  await lib.reports.decidePost(by, post.id, 'hide');

  const told = async (who: Member) => lib.Notice.find({ user: who.actor.id, app: 'alumni', kind: 'moderation_action' }).sort({ _id: 1 }).lean();
  const [[aboutPost], [aboutReply]] = [await told(author), await told(replier)];
  assert.deepEqual([aboutPost.title, aboutReply.title], ['Your post was hidden', 'Your reply was hidden']);
  const idOf = ({ href }: { href: string }) => href.split('/').at(-1)!;
  const seen = await lib.hidings.ownHiding(HIDEABLE, replier.actor, idOf(aboutReply));
  assert.deepEqual([seen.text, seen.message], ['Nobody should work there', 'Tell him in private.']);
  assert.doesNotMatch(JSON.stringify([aboutPost, aboutReply, seen]), /let go|Office \d/);

  await lib.hidings.askAgain(HIDEABLE, author.actor, idOf(aboutPost), 'It is a real opening');
  await lib.hidings.askAgain(HIDEABLE, replier.actor, idOf(aboutReply), 'I meant the hours');
  assert.equal((await lib.records.overview(campus)).counts.looks, 2);
  await lib.hidings.answerLook(HIDEABLE, by, idOf(aboutPost), true, '');
  await lib.hidings.answerLook(HIDEABLE, by, idOf(aboutReply), true, '');
  assert.deepEqual([(await told(author)).at(-1)!.title, (await told(replier)).at(-1)!.title], ['Your post is back', 'Your reply is back']);
  const back = (await lib.feed.readFeed(reporter, {})).posts.find(({ id }) => id === post.id)!;
  assert.deepEqual(back.replies.map(({ text }) => text), ['Nobody should work there']);
  // Someone at another college cannot look at any of it, whatever they are there.
  const elsewhere = await office(await college('People Told Elsewhere'));
  assert.deepEqual(await lib.hidings.waitingLooks(HIDEABLE, elsewhere), []);
  await assert.rejects(lib.hidings.answerLook(HIDEABLE, elsewhere, idOf(aboutPost), false, ''), status(409));
});
