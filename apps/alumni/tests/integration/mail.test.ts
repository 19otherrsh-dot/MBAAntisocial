/** Email to many people: who may be written to, caps, stopping, bounces, and never twice. */
import assert from 'node:assert/strict';
import { env } from '@campus/core/env';
import type { OutgoingEmail } from '@campus/core/email';
import { MailerDown, type BulkMailer } from '@campus/core/mail/bulk';
import { isolatedDatabase, it } from '@campus/core/testing/db';
import { helpers, load, type Lib } from './support';

let lib: Lib;
isolatedDatabase('alumni-mail', async () => { lib = await load(); });
const { college, office, alum } = helpers(() => lib);

class FakeMailer implements BulkMailer {
  readonly size = 2;
  sent: OutgoingEmail[] = [];
  keys = new Set<string>();
  failNext = 0;
  async send(messages: readonly OutgoingEmail[], key: string) {
    if (this.failNext > 0) {
      this.failNext -= 1;
      throw new MailerDown('down');
    }
    this.keys.add(key);
    this.sent.push(...messages);
    return messages.map(({ to }) => `id-${to}-${this.sent.length}`);
  }
  get to() { return this.sent.map(({ to }) => to).sort(); }
}

const people = async (campus: string, emails: string[], over = {}) =>
  lib.Record.insertMany(emails.map((email, index) => ({ campus, name: `Person ${index}`, email, gradYear: 2015, keys: [], source: 'manual', ...over })));
const campaign = async (by: { id: string; name: string; campus: string }, kind = 'invite', criteria = {}) => {
  const doc = await lib.mail.default.create({ campus: by.campus, kind, subject: 'Hello {first name}', body: 'Come and join us.', criteria, createdBy: by.id, createdByName: by.name });
  await lib.queue.enqueue({ type: lib.mailJob.CAMPAIGN_JOB, campus: by.campus, payload: { campaignId: String(doc._id) }, dedupeKey: `campaign:${doc._id}` });
  return String(doc._id);
};
const run = (mailer: BulkMailer | null) => lib.queue.drain([lib.mailJob.campaignHandler(() => mailer) as never], 20_000);
const dueNow = async () => { const Job = (await import('@campus/core/models/BackgroundJob')).default; await Job.updateMany({ status: 'queued' }, { $set: { runAt: new Date(0) } }); };
const state = async (id: string) => (await lib.mail.default.findById(id).lean())!;

it('invitations go to people who have not joined and have not said no, once each', async () => {
  const campus = await college('Mail A');
  const by = await office(campus);
  await alum(campus, 2015);
  await people(campus, ['a@m.in', 'b@m.in', 'c@m.in', 'a@m.in', 'no@m.in', 'dead@m.in', '']);
  await people(campus, ['wrong@m.in'], { disputedAt: new Date() });
  await people(campus, ['forget@m.in'], { erasureRequestedAt: new Date() });
  await people(campus, ['late@m.in'], { gradYear: 2020 });
  await lib.mail.MailSuppression.create([{ campus, email: 'no@m.in', reason: 'unsubscribed' }, { campus: '*', email: 'dead@m.in', reason: 'bounced' }, { campus: 'Mail Z', email: 'b@m.in', reason: 'unsubscribed' }]);
  const mailer = new FakeMailer();
  const id = await campaign(by, 'invite', { gradTo: 2016 });
  await run(mailer);
  assert.deepEqual(mailer.to, ['a@m.in', 'b@m.in', 'c@m.in']);
  const done = await state(id);
  assert.deepEqual([done.status, done.counts.sent, done.counts.skipped], ['sent', 3, 3]);
  const [first] = mailer.sent;
  assert.equal(first.subject, 'Hello Person');
  assert.match(first.headers!['List-Unsubscribe'], /^<http.*\/api\/unsubscribe\?token=/);
  // Everyone's own link, tied to their own address.
  assert.equal(new Set(mailer.sent.map(({ action }) => action!.url)).size, 3);
  await lib.claims.previewClaim(new URL(first.action!.url).searchParams.get('token')!);
  assert.equal(await lib.Record.countDocuments({ campus, invitedAt: { $exists: true } }), 3);
});

it('news goes only to members who agreed, and unsubscribing is final until they say yes again', async () => {
  const campus = await college('Mail B');
  const by = await office(campus);
  const yes = await alum(campus, 2015, { collegeEmail: true, employer: 'Hushcorp', visibility: { employer: 'me' } });
  await alum(campus, 2015);
  await people(campus, ['listed@m.in']);
  const mailer = new FakeMailer();
  await campaign(by, 'news');
  await campaign(by, 'news', { employer: 'Hushcorp' });
  await run(mailer);
  assert.deepEqual(mailer.to, [yes.actor.email], 'and nobody can be picked out by an employer they hide');

  const token = new URL(mailer.sent[0].footerLink!.url).searchParams.get('token')!;
  await lib.preferences.unsubscribe(token);
  await lib.preferences.unsubscribe(token);
  assert.equal((await lib.Profile.findOne({ user: yes.actor.id }).lean())!.collegeEmail, false);
  assert.equal(await lib.Consent.countDocuments({ user: yes.actor.id, source: 'unsubscribe', granted: false }), 1);
  await assert.rejects(lib.preferences.unsubscribe(`${token}x`));
  await campaign(by, 'news');
  await run(mailer);
  assert.equal(mailer.sent.length, 1);
  await lib.profile.setChoice(yes, 'college_email', true);
  await campaign(by, 'news');
  await run(mailer);
  assert.equal(mailer.sent.length, 2);
});

it('a provider that is down costs time, not duplicates or allowance', async () => {
  const campus = await college('Mail C');
  const id = await campaign(await office(campus));
  await people(campus, ['a@c.in', 'b@c.in', 'c@c.in']);
  const mailer = new FakeMailer();
  mailer.failNext = 1;
  await run(mailer);
  assert.equal((await state(id)).status, 'sending');
  assert.equal(await lib.mail.MailDelivery.countDocuments({ campus }), 0, 'nobody is marked as written to');
  await dueNow();
  await run(mailer);
  assert.deepEqual(mailer.to, ['a@c.in', 'b@c.in', 'c@c.in']);
  const { usageOf } = await import('@campus/core/plans/usage');
  const usage = await usageOf((await lib.institutes.byKey(campus))!);
  assert.equal(usage.find(({ metric }) => metric === 'emails')!.used, 3);
});

it('the daily limit pauses a campaign and it carries on later; the monthly one does too', async () => {
  const campus = await college('Mail D');
  const id = await campaign(await office(campus));
  await people(campus, ['a@d.in', 'b@d.in', 'c@d.in']);
  const mailer = new FakeMailer();
  const settings = env as { MAIL_DAILY_LIMIT_PER_COLLEGE: number };
  const usual = settings.MAIL_DAILY_LIMIT_PER_COLLEGE;
  settings.MAIL_DAILY_LIMIT_PER_COLLEGE = 2;
  try {
    // More often than a job may fail: waiting must not count as failing.
    for (let i = 0; i < 7; i += 1) { await run(mailer); await dueNow(); }
    assert.equal(mailer.sent.length, 2);
    assert.match((await state(id)).statusNote, /today’s sending limit/);
  } finally {
    settings.MAIL_DAILY_LIMIT_PER_COLLEGE = usual;
  }
  await lib.Institute.updateOne({ key: campus }, { $set: { limits: { emails: 2 } } });
  lib.institutes.forget();
  await run(mailer);
  assert.match((await state(id)).statusNote, /this month’s emails/);
  await lib.Institute.updateOne({ key: campus }, { $set: { limits: {} } });
  lib.institutes.forget();
  await dueNow();
  await run(mailer);
  assert.deepEqual([(await state(id)).status, mailer.to], ['sent', ['a@d.in', 'b@d.in', 'c@d.in']]);
});

it('nobody hears from a college more than four times a month', async () => {
  const campus = await college('Mail E');
  const by = await office(campus);
  await people(campus, ['a@e.in']);
  const mailer = new FakeMailer();
  for (let i = 0; i < 6; i += 1) { await campaign(by); await run(mailer); }
  assert.equal(mailer.sent.length, lib.mailJob.PER_PERSON.emails);
});

it('a dead address is not written to again by anyone; a complaint stops that college', async () => {
  const [campus, other] = [await college('Mail F'), await college('Mail G')];
  const id = await campaign(await office(campus));
  await people(campus, ['dead@f.in', 'cross@f.in', 'full@f.in']);
  await people(other, ['dead@f.in', 'cross@f.in', 'full@f.in']);
  const mailer = new FakeMailer();
  await run(mailer);
  const idOf = async (email: string) => (await lib.mail.MailDelivery.findOne({ campus, email }).lean())!.providerId!;
  const events = [
    { type: 'email.bounced', data: { email_id: await idOf('dead@f.in'), bounce: { type: 'Permanent' } } },
    { type: 'email.bounced', data: { email_id: await idOf('full@f.in'), bounce: { type: 'Transient' } } },
    { type: 'email.complained', data: { email_id: await idOf('cross@f.in') } },
    { type: 'email.delivered', data: {} },
  ];
  for (const event of [...events, ...events]) await lib.events.recordMailEvent(event);
  const { counts } = await state(id);
  assert.deepEqual([counts.bounced, counts.complained], [1, 1], 'told twice, counted once');
  const later = new FakeMailer();
  await campaign(await office(other));
  await run(later);
  assert.deepEqual(later.to, ['cross@f.in', 'full@f.in']);
});

it('stopping a campaign stops it, and without email set up it waits', async () => {
  const campus = await college('Mail H');
  const id = await campaign(await office(campus));
  await people(campus, ['a@h.in']);
  await run(null);
  assert.match((await state(id)).statusNote, /not set up/);
  await lib.mail.default.updateOne({ _id: id }, { $set: { status: 'stopped' } });
  const mailer = new FakeMailer();
  await dueNow();
  await run(mailer);
  assert.equal(mailer.sent.length, 0);
});

it('a demo college seems to send, and nothing leaves', async () => {
  const campus = 'Mail Demo';
  await college(campus);
  await lib.Institute.updateOne({ key: campus }, { $set: { demo: true } });
  lib.institutes.forget();
  await people(campus, ['a@demo.example', 'b@demo.example', 'someone@real.edu']);
  const by = await office(campus);
  const mailer = new FakeMailer();
  const id = await campaign(by);
  await run(mailer);
  const { status, counts, statusNote } = await state(id);
  assert.deepEqual([status, counts.sent, counts.skipped], ['sent', 3, 0]);
  assert.match(statusNote, /nothing was really sent/);
  assert.deepEqual(mailer.sent, []);
  // Not even set up, it still shows how it would go.
  const other = await campaign(by);
  await run(null);
  assert.equal((await state(other)).status, 'sent');
  // The presenter's own address is made up too, and trying it out is no error.
  await lib.campaigns.sendTest(by as never, { kind: 'invite', subject: 'Hello there', body: 'Come and join us.', criteria: {} });
});

it('a real college never writes to an address nobody can have', async () => {
  const campus = 'Mail Made Up';
  await college(campus);
  await people(campus, ['a@demo.example', 'b@real.edu']);
  const mailer = new FakeMailer();
  const id = await campaign(await office(campus));
  await run(mailer);
  assert.deepEqual(mailer.to, ['b@real.edu']);
  assert.equal((await state(id)).counts.skipped, 1);
});
