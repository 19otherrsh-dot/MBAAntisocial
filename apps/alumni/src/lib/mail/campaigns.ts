import { z } from 'zod';
import { criteriaSchema, describe } from '@campus/core/alumni/criteria';
import { ApiError } from '@campus/core/api/errors';
import type { Actor } from '@campus/core/api/handler';
import { recordAudit } from '@campus/core/audit';
import { sendEmail } from '@campus/core/email';
import { env } from '@campus/core/env';
import { instituteFor, type Institute } from '@campus/core/institutes/directory';
import { enqueue } from '@campus/core/jobs/queue';
import BackgroundJob from '@campus/core/models/BackgroundJob';
import Campaign, { type ICampaign } from '@campus/core/models/Campaign';
import { CAMPAIGN_JOB, composeFor } from './job';
import { MAIL_KIND_IDS, MAIL_KINDS, type MailKindId } from './recipients';

/** Writing to many alumni at once: compose, try it on yourself, send, stop. */
export const campaignSchema = z.object({
  kind: z.enum(MAIL_KIND_IDS),
  subject: z.string().trim().min(3, 'Give it a subject.').max(150),
  body: z.string().trim().min(10, 'Write a little more.').max(10_000),
  criteria: criteriaSchema.default({}),
});
type Draft = z.infer<typeof campaignSchema>;

function assertCanSend({ demo }: Pick<Institute, 'demo'>): void {
  if (!demo && !env.emailConfigured) throw new ApiError(503, 'email_not_configured', 'Email is not set up on this server yet. Ask the platform team to add it.');
}

export const audienceSize = (campus: string, kind: MailKindId, criteria: Draft['criteria']) => MAIL_KINDS[kind].count(campus, criteria);

export async function sendTest(by: Actor, draft: Draft): Promise<void> {
  const institute = await instituteFor(by.campus);
  assertCanSend(institute);
  if (institute.demo) return;
  const message = composeFor({ ...draft, campus: by.campus }, institute, { email: by.email, name: by.name, action: { label: draft.kind === 'invite' ? 'Join now' : 'Open', url: env.APP_URL } });
  // The unsubscribe link would work, and stop the sender's own email.
  if (!(await sendEmail({ ...message, subject: `[Test] ${message.subject}`, footerLink: undefined, headers: undefined }))) {
    throw ApiError.conflict('The test could not be sent. Try again in a minute.');
  }
}

export async function startCampaign(by: Actor, draft: Draft): Promise<{ id: string }> {
  assertCanSend(await instituteFor(by.campus));
  if ((await audienceSize(by.campus, draft.kind, draft.criteria)) === 0) throw ApiError.conflict('Nobody matches that, so there is no one to send it to.');
  const campaign = await Campaign.create({ ...draft, campus: by.campus, audienceLabel: describe(draft.criteria), createdBy: by.id, createdByName: by.name });
  const id = String(campaign._id);
  await enqueue({ type: CAMPAIGN_JOB, campus: by.campus, payload: { campaignId: id }, dedupeKey: jobKey(id) });
  await recordAudit({ actor: by, action: 'email.sent', target: { type: 'campaign', id, label: draft.subject }, detail: { kind: draft.kind, to: campaign.audienceLabel } });
  return { id };
}

export async function stopCampaign(by: Actor, id: string): Promise<void> {
  const stopped = await Campaign.findOneAndUpdate(
    { _id: id, campus: by.campus, status: { $in: ['sending', 'paused'] } },
    { $set: { status: 'stopped', statusNote: `Stopped by ${by.name}.`, finishedAt: new Date() } }
  ).lean();
  if (!stopped) throw ApiError.conflict('It has already finished.');
  await recordAudit({ actor: by, action: 'email.stopped', target: { type: 'campaign', id, label: stopped.subject } });
}

const present = (doc: ICampaign) => ({
  id: String(doc._id), kind: doc.kind as MailKindId, subject: doc.subject, audience: doc.audienceLabel, status: doc.status, note: doc.statusNote, counts: doc.counts,
  by: doc.createdByName, at: doc.createdAt,
});
const jobKey = (id: unknown) => `campaign:${id}`;

export async function listCampaigns(campus: string) {
  const docs = await Campaign.find({ campus }).sort({ createdAt: -1 }).limit(50).lean<ICampaign[]>();
  const active = docs.filter((doc) => doc.status === 'sending' || doc.status === 'paused').map((doc) => jobKey(doc._id));
  const stuck = new Set(active.length ? await BackgroundJob.find({ dedupeKey: { $in: active }, status: 'failed' }).distinct('dedupeKey') : []);
  return docs.map((doc) => ({ ...present(doc), stuck: stuck.has(jobKey(doc._id)) }));
}
export type CampaignRow = Awaited<ReturnType<typeof listCampaigns>>[number];

/** Carries on with one the email provider would not take, from where it stopped. */
export async function resumeCampaign(by: Actor, id: string): Promise<void> {
  if (!(await Campaign.exists({ _id: id, campus: by.campus }))) throw ApiError.notFound('That email no longer exists.');
  await BackgroundJob.updateOne(
    { dedupeKey: jobKey(id), status: 'failed' },
    { $set: { status: 'queued', attempts: 0, runAt: new Date(), error: '' }, $unset: { finishedAt: 1 } }
  );
}
