import { createHash } from 'node:crypto';
import { Types } from 'mongoose';
import { isMadeUp, mayEmail, type OutgoingEmail } from '@campus/core/email';
import { env } from '@campus/core/env';
import { instituteFor, type Institute } from '@campus/core/institutes/directory';
import type { JobHandler } from '@campus/core/jobs/queue';
import { PRETEND_MAILER, type BulkMailer } from '@campus/core/mail/bulk';
import Campaign, { MailDelivery, MailSuppression, type ICampaign } from '@campus/core/models/Campaign';
import { giveBackUsage, takeUsage } from '@campus/core/plans/usage';
import { letterhead } from '../joining/letters';
import { unsubscribeHeaders, unsubscribeUrl } from './preferences';
import { MAIL_KINDS, type MailKind, type MailKindId, type Recipient } from './recipients';

/** One person hears from a college this often at most, however many people there are pressing Send. */
export const PER_PERSON = { emails: 4, days: 30 } as const;
const DAY = 86_400_000;

export const CAMPAIGN_JOB = 'alumni-campaign';
const NOT_REALLY = 'This is a demo college, so nothing was really sent.';

export function composeFor(campaign: Pick<ICampaign, 'subject' | 'body' | 'kind' | 'campus'>, institute: Institute, to: Pick<Recipient, 'email' | 'name' | 'action'>): OutgoingEmail {
  const kind: MailKind = MAIL_KINDS[campaign.kind as MailKindId];
  const fill = (text: string) => text.replaceAll('{first name}', to.name.split(' ')[0]).replaceAll('{name}', to.name);
  return {
    to: to.email,
    from: letterhead(institute),
    subject: fill(campaign.subject),
    intro: fill(campaign.body),
    action: to.action,
    footnote: kind.because(institute.name),
    footerLink: { label: `Stop emails from ${institute.name}`, url: unsubscribeUrl(campaign.campus, to.email) },
    headers: unsubscribeHeaders(campaign.campus, to.email),
  };
}

/** Leaves out anyone who should not hear from this college, or has heard enough this month. In a demo nothing leaves, so any address will do. */
async function allowed({ key: campus, demo }: Pick<Institute, 'key' | 'demo'>, recipients: Recipient[]): Promise<Recipient[]> {
  const emails = recipients.map((recipient) => recipient.email).filter(Boolean);
  const [suppressed, recent] = await Promise.all([
    MailSuppression.find({ email: { $in: emails }, campus: { $in: [campus, '*'] } }).distinct('email'),
    MailDelivery.aggregate<{ _id: string }>([
      { $match: { campus, email: { $in: emails }, status: { $ne: 'failed' }, createdAt: { $gt: new Date(Date.now() - PER_PERSON.days * DAY) } } },
      { $group: { _id: '$email', n: { $sum: 1 } } },
      { $match: { n: { $gte: PER_PERSON.emails } } },
    ]),
  ]);
  const out = new Set([...suppressed, ...recent.map(({ _id }) => _id)]);
  const seen = new Set<string>();
  const canHave = (email: string) => demo || (mayEmail(email, env) && !isMadeUp(email));
  return recipients.filter(({ email }) => {
    if (!email || out.has(email) || seen.has(email) || !canHave(email)) return false;
    seen.add(email);
    return true;
  });
}

/** Writes down who is about to be written to. Whoever is already there has had this email. */
async function claim(campaign: ICampaign, recipients: Recipient[]): Promise<Array<Recipient & { delivery: Types.ObjectId }>> {
  const rows = recipients.map((recipient) => ({ ...recipient, delivery: new Types.ObjectId() }));
  const result = await MailDelivery.bulkWrite(
    rows.map(({ email, delivery }) => ({
      updateOne: {
        filter: { campaign: campaign._id, email },
        update: { $setOnInsert: { _id: delivery, campus: campaign.campus, status: 'sending', createdAt: new Date() } },
        upsert: true,
      },
    })),
    { ordered: false }
  );
  const ours = new Set(Object.values(result.upsertedIds).map(String));
  return rows.filter(({ delivery }) => ours.has(String(delivery)));
}

type Step = { sent: number; failed: number } | { wait: string; resumeAt: Date };

async function sendTo(campaign: ICampaign, institute: Institute, mailer: BulkMailer, recipients: Recipient[]): Promise<Step> {
  const claimed = await claim(campaign, recipients);
  if (claimed.length === 0) return { sent: 0, failed: 0 };
  const ids = claimed.map(({ delivery }) => delivery);
  const release = () => MailDelivery.deleteMany({ _id: { $in: ids }, status: 'sending' });

  if (!(await takeUsage(campaign.campus, 'emails', claimed.length))) {
    await release();
    return { wait: 'You have used this month’s emails. It carries on next month, or when your limit is raised.', resumeAt: new Date(Date.now() + 6 * 3_600_000) };
  }
  // The same people again is the same email again, so the provider can tell a retry from a second send.
  const key = `${campaign._id}/${createHash('sha256').update(claimed.map(({ email }) => email).join()).digest('hex').slice(0, 40)}`;
  let results: Array<string | null>;
  try {
    results = await mailer.send(claimed.map((recipient) => composeFor(campaign, institute, recipient)), key);
  } catch (error) {
    await Promise.all([release(), giveBackUsage(campaign.campus, 'emails', claimed.length)]);
    throw error;
  }
  await MailDelivery.bulkWrite(
    claimed.map(({ delivery }, index) => ({
      updateOne: { filter: { _id: delivery }, update: { $set: results[index] ? { status: 'sent', providerId: results[index]! } : { status: 'failed' } } },
    })),
    { ordered: false }
  );
  const reached = claimed.filter((_, index) => results[index]);
  const kind: MailKind = MAIL_KINDS[campaign.kind as MailKindId];
  if (reached.length) await kind.sent?.(reached);
  return { sent: reached.length, failed: claimed.length - reached.length };
}

/** How many more this college may send today. */
const roomToday = async (campus: string) =>
  env.MAIL_DAILY_LIMIT_PER_COLLEGE - (await MailDelivery.countDocuments({ campus, status: { $ne: 'failed' }, createdAt: { $gt: new Date(Date.now() - DAY) } }));

/** Sends one campaign a page at a time. Pausing, stopping, or a server going away never means anyone gets it twice. */
export const campaignHandler = (mailer: () => BulkMailer | null): JobHandler<{ campaignId: string }> => ({
  type: CAMPAIGN_JOB,
  async run({ campaignId }, { cursor, save, shouldStop }) {
    let after = typeof cursor === 'string' ? new Types.ObjectId(cursor) : null;
    const pause = async (statusNote: string, resumeAt: Date) => {
      await Campaign.updateOne({ _id: campaignId, status: { $in: ['sending', 'paused'] } }, { $set: { status: 'paused', statusNote } });
      // Waiting is not being stuck: this keeps the attempts from adding up.
      await save(after ? String(after) : undefined, 0);
      return { done: false as const, resumeAt };
    };

    for (;;) {
      const campaign = await Campaign.findOne({ _id: campaignId, status: { $in: ['sending', 'paused'] } }).lean<ICampaign>();
      if (!campaign) return { done: true };
      const institute = await instituteFor(campaign.campus);
      const sender = institute.demo ? PRETEND_MAILER : mailer();
      if (!sender) return pause('Email is not set up on this server.', new Date(Date.now() + 3_600_000));
      if (institute.status !== 'active') return pause('Your college is paused.', new Date(Date.now() + 3_600_000));
      const room = await roomToday(campaign.campus);
      if (room <= 0) return pause('You have reached today’s sending limit. It carries on as room frees up.', new Date(Date.now() + 3_600_000));

      const kind: MailKind = MAIL_KINDS[campaign.kind as MailKindId];
      const page = await kind.page(campaign.campus, campaign.criteria, after, Math.min(sender.size, room));
      if (page.length === 0) {
        await Campaign.updateOne({ _id: campaign._id, status: { $in: ['sending', 'paused'] } }, { $set: { status: 'sent', statusNote: institute.demo ? NOT_REALLY : '', finishedAt: new Date() } });
        return { done: true };
      }
      const step = await sendTo(campaign, institute, sender, await allowed(institute, page));
      if ('wait' in step) return pause(step.wait, step.resumeAt);

      after = page[page.length - 1].id;
      await Campaign.updateOne({ _id: campaign._id }, { $inc: { 'counts.sent': step.sent, 'counts.failed': step.failed, 'counts.skipped': page.length - step.sent - step.failed } });
      await Campaign.updateOne({ _id: campaign._id, status: 'paused' }, { $set: { status: 'sending', statusNote: '' } });
      await save(String(after), page.length);
      if (shouldStop()) return { done: false };
    }
  },
});
