/** Getting in: links, matching, vouching, staff, and the people who must not get in. */
import assert from 'node:assert/strict';
import { Types } from 'mongoose';
import { signLink } from '@campus/core/security/signed';
import { isolatedDatabase, it } from '@campus/core/testing/db';
import { CHOICES, helpers, load, status, type Lib } from './support';

let lib: Lib;
isolatedDatabase('alumni-joining', async () => { lib = await load(); });
const { college, office, alum, actor, tokenOf } = helpers(() => lib);

const record = (campus: string, over = {}) =>
  lib.records.addRecord({ ...actor({ _id: new Types.ObjectId(), name: 'Office', email: 'o@x' }, campus) }, {
    name: 'Asha Rao', gradYear: 2015, email: 'asha@mail.in', phone: '9876543210', rollNumber: 'P1', programme: 'MBA', department: '', employer: 'Infosys', jobTitle: '', industry: '', city: 'Pune', ...over,
  }).then(({ id }) => lib.Record.findById(id).lean().then((found) => found!));
const newcomer = { language: 'en' as const, name: 'Asha Rao', email: '', password: 'a long password', corrections: { employer: 'TCS' }, choices: { directory: true, college_email: false } };
const membership = async (email: string, campus: string) => {
  const user = await lib.User.findOne({ email }).lean();
  return user && lib.access.membershipAt(user, campus);
};

it('a link sent by email lets its holder in, once, with their details filled in', async () => {
  const campus = await college('Join A');
  const row = await record(campus);
  const token = tokenOf(lib.links.claimUrl(row, 'email'));
  const preview = await lib.claims.previewClaim(token);
  assert.equal('phone' in preview, false, 'the number on file is not shown to whoever holds the link');

  // Two devices at once: one account, one membership.
  const results = await Promise.allSettled([lib.claims.claimAsNewcomer(token, newcomer), lib.claims.claimAsNewcomer(token, newcomer)]);
  assert.deepEqual(results.map((result) => result.status).sort(), ['fulfilled', 'rejected']);
  const user = (await lib.User.findOne({ email: 'asha@mail.in' }).lean())!;
  assert.ok(user.emailVerifiedAt, 'the link proved the address');
  const own = lib.access.membershipAt(user, campus)!;
  assert.deepEqual([own.role, own.batch, Boolean(own.alumniConfirmedAt)], ['alumni', '2013-15', true]);

  const profile = (await lib.Profile.findOne({ user: user._id }).lean())!;
  assert.deepEqual([profile.employer, profile.phone, profile.listed, profile.collegeEmail], ['TCS', '9876543210', true, false]);
  assert.equal(profile.visibility.phone, 'me', 'a number the college knew is private until they say otherwise');
  assert.equal((await lib.Record.findById(row._id).lean())!.employer, 'Infosys', 'the college’s record is not theirs to edit');
  const consents = await lib.Consent.find({ user: user._id }).lean();
  assert.deepEqual(consents.map(({ purpose, granted }) => [purpose, granted]).sort(), [['college_email', false], ['directory', true], ['terms', true]]);
  await assert.rejects(lib.claims.previewClaim(token), status(409));
});

it('a link stops working when it is old, forged, for a deleted record, or for a corrected address', async () => {
  const campus = await college('Join B');
  const row = await record(campus);
  const url = lib.links.claimUrl(row, 'email');
  const old = lib.links.claimUrl(row, 'email', Date.now() - 61 * 86_400_000);
  const forged = `${signLink('unsubscribe', [String(row._id), 'email', '99999999999'], row.email)}`;
  for (const token of [tokenOf(old), forged, 'junk', `${tokenOf(url)}x`]) await assert.rejects(lib.claims.previewClaim(token), status(404));
  await lib.claims.previewClaim(tokenOf(url));
  const by = await office(campus);
  const input = { name: row.name, gradYear: 2015, email: 'right@mail.in', phone: '', rollNumber: 'P1', programme: 'MBA', department: '', employer: '', jobTitle: '', industry: '', city: '' };
  await lib.records.updateRecord(by, String(row._id), input);
  await assert.rejects(lib.claims.previewClaim(tokenOf(url)), status(404), 'it had gone to the wrong person');
});

it('a link passed on by hand does not prove an address', async () => {
  const campus = await college('Join C');
  const row = await record(campus, { email: '', name: 'Hand Over', rollNumber: 'H1' });
  const token = tokenOf(lib.links.claimUrl(row, 'hand'));
  await assert.rejects(lib.claims.claimAsNewcomer(token, newcomer), status(422));
  const { email } = await lib.claims.claimAsNewcomer(token, { ...newcomer, email: 'hand@mail.in' });
  assert.equal((await lib.User.findOne({ email }).lean())!.emailVerifiedAt, undefined);
});

it('someone with an account joins with it: a graduate’s role changes, staff keep theirs', async () => {
  const [campus, other] = [await college('Join D'), await college('Join D2')];
  const student = await lib.User.create({ name: 'Was Student', email: 'was@mail.in', password: 'password1234', campus, batch: '2013-15', year: 2 });
  const row = await record(campus, { email: 'was@mail.in' });
  await assert.rejects(lib.claims.claimAsNewcomer(tokenOf(lib.links.claimUrl(row, 'email')), newcomer), status(409));
  await lib.claims.claimAsMember(tokenOf(lib.links.claimUrl(row, 'email')), String(student._id), { corrections: {}, choices: CHOICES, language: 'en' });
  assert.equal((await membership('was@mail.in', campus))!.role, 'alumni');

  const second = await record(other, { email: 'was@mail.in' });
  await lib.claims.claimAsMember(tokenOf(lib.links.claimUrl(second, 'email')), String(student._id), { corrections: {}, choices: CHOICES, language: 'en' });
  assert.equal((await membership('was@mail.in', other))!.role, 'alumni');

  const staff = await lib.User.create({ name: 'Staff', email: 'staff@mail.in', password: 'password1234', campus, batch: 'Staff', year: 2, role: 'admin' });
  const third = await record(campus, { email: 'staff@mail.in', name: 'Staff', rollNumber: 'S1' });
  await lib.claims.claimAsMember(tokenOf(lib.links.claimUrl(third, 'email')), String(staff._id), { corrections: {}, choices: CHOICES, language: 'en' });
  assert.equal((await membership('staff@mail.in', campus))!.role, 'admin');
});

it('a suspended member cannot get back in with a link, and keeps nothing by trying', async () => {
  const campus = await college('Join E');
  const user = await lib.User.create({ name: 'Out', email: 'out@mail.in', password: 'password1234', campus, batch: '2013-15', year: 2, suspendedAt: new Date() });
  const row = await record(campus, { email: 'out@mail.in' });
  await assert.rejects(lib.claims.claimAsMember(tokenOf(lib.links.claimUrl(row, 'email')), String(user._id), { corrections: {}, choices: CHOICES, language: 'en' }), status(403));
  assert.equal((await lib.Record.findById(row._id).lean())!.claimedBy, undefined);
});

it('“not me” stops the emails and tells staff which record is wrong', async () => {
  const campus = await college('Join F');
  const row = await record(campus, { email: 'stranger@mail.in' });
  await lib.claims.denyClaim(tokenOf(lib.links.claimUrl(row, 'email')));
  assert.equal((await lib.mail.MailSuppression.findOne({ campus, email: 'stranger@mail.in' }).lean())!.reason, 'not_theirs');
  assert.equal((await lib.records.searchRecords(campus, { state: 'wrong_person', page: 1, limit: 20 })).records.length, 1);
});

const ask = (over = {}) => ({ name: 'Ravi Kumar', email: 'ravi@mail.in', gradYear: 2015, programme: '', rollNumber: '', note: '', ...over });
const confirmed = async (campus: string, over = {}) => {
  await lib.requests.requestToJoin((await lib.institutes.byKey(campus))!.slug, ask(over));
  await lib.JoinRequest.updateMany({ campus }, { $set: { emailConfirmedAt: new Date() } });
  return String((await lib.JoinRequest.findOne({ campus, email: ask(over).email, status: 'waiting' }).lean())!._id);
};

it('two batchmates can vouch for someone; others cannot, and nor can people who were vouched in', async () => {
  const campus = await college('Join G');
  const id = await confirmed(campus);
  const [one, two] = [await alum(campus, 2015), await alum(campus, 2015)];
  const wrongYear = await alum(campus, 2016);
  const vouchedIn = await alum(campus, 2015, { via: 'vouched' });
  const elsewhere = await alum(await college('Join G2'), 2015);
  for (const outsider of [wrongYear, vouchedIn, elsewhere]) {
    assert.deepEqual(await lib.requests.waitingInBatch(outsider), []);
    await assert.rejects(lib.requests.vouch(outsider, id, true));
  }
  const [shown] = await lib.requests.waitingInBatch(one);
  assert.deepEqual(Object.keys(shown).sort(), ['gradYear', 'id', 'name', 'note', 'programme'], 'how to reach them is not shown');
  await lib.requests.vouch(one, id, true);
  await assert.rejects(lib.requests.vouch(one, id, true), status(404), 'one person counts once');
  assert.equal((await lib.JoinRequest.findById(id).lean())!.status, 'waiting');
  await lib.requests.vouch(two, id, true);
  assert.equal((await lib.JoinRequest.findById(id).lean())!.status, 'approved');
  assert.equal(await lib.User.countDocuments({ email: 'ravi@mail.in' }), 0, 'they still have to open their link');
  assert.equal(await lib.Record.countDocuments({ campus, email: 'ravi@mail.in', claimedBy: { $exists: false } }), 1);
});

it('one voucher is enough for someone who matches the list, and a doubt sends them to staff', async () => {
  const campus = await college('Join H');
  await record(campus, { name: 'Ravi Kumar', email: 'old@work.in', rollNumber: 'R7' });
  const mate = await alum(campus, 2015);
  const doubter = await alum(campus, 2015);
  const id = await confirmed(campus, { rollNumber: 'r-7' });
  await lib.requests.vouch(doubter, id, false);
  await lib.requests.vouch(mate, id, true);
  assert.equal((await lib.JoinRequest.findById(id).lean())!.status, 'waiting');

  const [entry] = await lib.requests.queue(campus);
  assert.deepEqual([entry.vouchedBy.length, entry.doubtedBy.length, entry.onList?.email], [1, 1, 'old@work.in']);
  const by = await office(campus);
  await assert.rejects(lib.requests.approve(await office(await college('Join H2')), id), status(404));
  const { url } = await lib.requests.approve(by, id);
  assert.ok(url, 'email is off, so staff get the link to pass on');
  const { email } = await lib.claims.claimAsNewcomer(tokenOf(url), { ...newcomer, name: 'Ravi Kumar', email: 'ravi@mail.in' });
  assert.equal((await membership(email, campus))!.role, 'alumni');
  assert.equal(await lib.Record.countDocuments({ campus, name: 'Ravi Kumar' }), 1, 'their line was used, not a second one');
  await assert.rejects(lib.requests.approve(by, id), status(404));
});

it('a stranger cannot rewrite a request whose address is confirmed, nor put words in it', async () => {
  const campus = await college('Join I');
  const id = await confirmed(campus, { note: 'the real one' });
  await lib.requests.requestToJoin('join-i', ask({ note: 'an impostor', gradYear: 1990 }));
  const kept = (await lib.JoinRequest.findById(id).lean())!;
  assert.deepEqual([kept.note, kept.gradYear], ['the real one', 2015]);
  await lib.Institute.updateOne({ key: campus }, { $set: { 'alumniOffice.joinOpen': false } });
  lib.institutes.forget();
  await assert.rejects(lib.requests.requestToJoin('join-i', ask()), status(404));
});

it('someone who only said they graduated here waits, unless a proven address is on the list', async () => {
  const campus = await college('Join J');
  const make = (email: string, over = {}) => lib.User.create({ name: 'Said So', email, password: 'password1234', campus, batch: '2013-15', year: 2, role: 'alumni', ...over });
  await record(campus, { email: 'known@mail.in', name: 'Known Person', rollNumber: 'K1' });
  await record(campus, { email: 'typed@mail.in', name: 'Typed Person', rollNumber: 'K2' });
  const proven = await make('known@mail.in', { emailVerifiedAt: new Date() });
  const unproven = await make('typed@mail.in');
  const unknown = await make('unknown@mail.in', { emailVerifiedAt: new Date() });
  assert.equal(await lib.members.confirmFromList(String(proven._id), campus), true);
  assert.equal(await lib.members.confirmFromList(String(unproven._id), campus), false, 'anyone can type an address');
  assert.equal(await lib.members.confirmFromList(String(unknown._id), campus), false);
  assert.equal(await lib.members.profileOf(String(unknown._id), campus), null);
  await assert.rejects(lib.member.memberOf({ ...actor(unknown, campus), isVerified: false }), status(403));

  // They ask, staff approve, and the account they had becomes a confirmed one.
  await lib.requests.requestAsMember({ ...actor(unknown, campus), isVerified: false }, { gradYear: 2015, programme: '', rollNumber: '', note: '' });
  const [entry] = await lib.requests.queue(campus);
  await lib.requests.approve(await office(campus), entry.id);
  assert.ok((await membership('unknown@mail.in', campus))!.alumniConfirmedAt);
  assert.equal((await lib.members.profileOf(String(unknown._id), campus))!.gradYear, 2015);
});

it('an address shared by several people on the list proves none of them', async () => {
  const campus = await college('Join K');
  await record(campus, { email: 'office@co.in', name: 'One Person', rollNumber: '1' });
  await record(campus, { email: 'office@co.in', name: 'Two Person', rollNumber: '2' });
  const user = await lib.User.create({ name: 'Three', email: 'office@co.in', password: 'password1234', campus, batch: '2013-15', year: 2, role: 'alumni', emailVerifiedAt: new Date() });
  assert.equal(await lib.members.confirmFromList(String(user._id), campus), false);
});
