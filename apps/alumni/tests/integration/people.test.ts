/** What members can see of each other: the directory, the feed, chapters, and leaving. */
import assert from 'node:assert/strict';
import { isolatedDatabase, it } from '@campus/core/testing/db';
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
  await assert.rejects(lib.feed.decideReport(officeA, post.id, false), status(404));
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
  const [reported] = await lib.feed.reportedPosts(campus);
  assert.deepEqual([reported.text, reported.reports.length], ['Batch only', 1]);
  await lib.feed.decideReport(by, batch.id, false);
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
