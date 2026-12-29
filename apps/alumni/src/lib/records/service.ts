import { helpFigures } from '@campus/core/reputation/figures';
import { z } from 'zod';
import { criteriaSchema, containing, recordsWhere } from '@campus/core/alumni/criteria';
import { directorySize } from '@campus/core/alumni/findable';
import { keysOf } from '@campus/core/alumni/identity';
import { ApiError } from '@campus/core/api/errors';
import { pageMeta, paginate, paginationSchema, type Actor } from '@campus/core/api/handler';
import { recordAudit } from '@campus/core/audit';
import { env } from '@campus/core/env';
import { instituteFor } from '@campus/core/institutes/directory';
import { AlumniEvent } from '@campus/core/models/AlumniEvent';
import AlumniProfile from '@campus/core/models/AlumniProfile';
import AlumniRecord, { RECORDS_ORDER, type IAlumniRecord } from '@campus/core/models/AlumniRecord';
import AlumniPost from '@campus/core/models/AlumniPost';
import { looksWaiting } from '@campus/core/moderation/hidings';
import JoinRequest from '@campus/core/models/JoinRequest';
import { instituteLimits, usageOf } from '@campus/core/plans/usage';
import { isWaiting } from '../feed/reports';
import { claimUrl } from '../joining/links';
import { sendClaimLink } from '../joining/letters';

/** The college's own list. What people say about themselves is on their profile, and is not shown here. */
const text = (max: number) => z.string().trim().max(max).default('');
export const recordSchema = z.object({
  name: z.string().trim().min(2, 'Enter a name.').max(80),
  gradYear: z.coerce.number({ message: 'Enter a year.' }).int().min(1900, 'Enter a year like 2015.').max(2100, 'Enter a year like 2015.'),
  email: z.union([z.literal(''), z.email('Enter an email address.').max(200)]).default('').transform((email) => email.toLowerCase()),
  phone: text(30), rollNumber: text(60), programme: text(120), department: text(120),
  employer: text(160), jobTitle: text(160), industry: text(80), city: text(80),
});

/** The states a record can be in, and how to find each. A new filter is a new entry. */
const STATES = {
  joined: { claimedBy: { $exists: true } },
  not_joined: { claimedBy: { $exists: false } },
  invited: { claimedBy: { $exists: false }, invitedAt: { $exists: true } },
  no_email: { claimedBy: { $exists: false }, email: '' },
  wrong_person: { disputedAt: { $exists: true } },
  asked_to_delete: { erasureRequestedAt: { $exists: true } },
} as const;
export const RECORD_STATES = Object.keys(STATES) as [keyof typeof STATES, ...(keyof typeof STATES)[]];

export const recordsQuery = paginationSchema.extend({
  ...criteriaSchema.shape,
  q: z.string().trim().max(80).optional(),
  state: z.enum(RECORD_STATES).optional(),
});

const present = (record: IAlumniRecord) => ({
  id: String(record._id), name: record.name, email: record.email, phone: record.phone, rollNumber: record.rollNumber, programme: record.programme,
  department: record.department, gradYear: record.gradYear, employer: record.employer, jobTitle: record.jobTitle, industry: record.industry, city: record.city,
  joined: Boolean(record.claimedBy), invited: Boolean(record.invitedAt), wrongPerson: Boolean(record.disputedAt), askedToDelete: Boolean(record.erasureRequestedAt),
});
export type RecordRow = ReturnType<typeof present>;

export async function searchRecords(campus: string, { q, state, page, limit, ...criteria }: z.infer<typeof recordsQuery>) {
  const where = recordsWhere(campus, criteria, [
    ...(state ? [STATES[state]] : []),
    ...(q ? q.split(/\s+/).slice(0, 6).map((word) => ({ $or: ['name', 'email', 'rollNumber'].map((field) => ({ [field]: containing(word) })) })) : []),
  ]);
  const { skip } = paginate({ page, limit });
  const [rows, total] = await Promise.all([
    AlumniRecord.find(where).sort({ gradYear: -1, _id: 1 }).skip(skip).limit(limit).lean<IAlumniRecord[]>(),
    // Unfiltered, it is the college's whole list.
    Object.keys(where).length > 1 ? AlumniRecord.countDocuments(where) : AlumniRecord.countDocuments(where).hint(RECORDS_ORDER),
  ]);
  return { records: rows.map(present), pagination: pageMeta({ page, limit }, total) };
}

async function find(campus: string, id: string): Promise<IAlumniRecord> {
  const record = await AlumniRecord.findOne({ _id: id, campus }).lean<IAlumniRecord>();
  if (!record) throw ApiError.notFound('That record no longer exists.');
  return record;
}

const target = (record: Pick<IAlumniRecord, '_id' | 'name'>) => ({ type: 'record', id: String(record._id), label: record.name });

export async function addRecord(by: Actor, input: z.infer<typeof recordSchema>): Promise<{ id: string }> {
  const institute = await instituteFor(by.campus);
  const limit = instituteLimits(institute).records;
  if ((await usageOf(institute)).find((line) => line.metric === 'records')!.used >= limit) {
    throw new ApiError(403, 'records_full', `Your plan includes ${limit.toLocaleString('en-IN')} records. Ask us to raise it.`);
  }
  const record = await AlumniRecord.create({ ...input, campus: by.campus, keys: keysOf(input), source: 'manual' });
  await recordAudit({ actor: by, action: 'record.added', target: target(record) });
  return { id: String(record._id) };
}

export async function updateRecord(by: Actor, id: string, input: z.infer<typeof recordSchema>): Promise<void> {
  const record = await find(by.campus, id);
  const fields = Object.keys(input).filter((field) => input[field as keyof typeof input] !== record[field as keyof typeof input]);
  if (fields.length === 0) return;
  await AlumniRecord.updateOne(
    { _id: id, campus: by.campus },
    // A corrected address deserves a fresh start.
    { $set: { ...input, keys: keysOf(input) }, ...(fields.includes('email') ? { $unset: { disputedAt: 1, invitedAt: 1 } } : {}) },
    { runValidators: true }
  );
  // Which fields, not what was in them: the log outlives the record.
  await recordAudit({ actor: by, action: 'record.updated', target: target(record), detail: { fields } });
}

/** Deleting a record does not touch the account of someone who joined with it. */
export async function deleteRecord(by: Actor, id: string): Promise<void> {
  const record = await find(by.campus, id);
  await AlumniRecord.deleteOne({ _id: id, campus: by.campus });
  // Someone who asked to be forgotten should not be named in the log of it.
  await recordAudit({ actor: by, action: 'record.deleted', target: record.erasureRequestedAt ? { type: 'record', id } : target(record) });
}

const unclaimed = (record: IAlumniRecord) => {
  if (record.claimedBy) throw ApiError.conflict(`${record.name} has already joined.`);
  if (record.erasureRequestedAt) throw ApiError.conflict('They asked the college to delete this record.');
  return record;
};

/** A link to pass on by hand, for someone whose email the college does not have. */
export async function copyLink(by: Actor, id: string): Promise<{ url: string }> {
  const record = unclaimed(await find(by.campus, id));
  await recordAudit({ actor: by, action: 'record.link_copied', target: target(record) });
  return { url: claimUrl(record, 'hand') };
}

export async function emailLink(by: Actor, id: string): Promise<{ delivered: boolean }> {
  const record = unclaimed(await find(by.campus, id));
  if (!record.email) throw ApiError.conflict('There is no email on this record. Add one, or copy the link instead.');
  const { delivered } = await sendClaimLink(await instituteFor(by.campus), record);
  if (!delivered) throw ApiError.conflict('The email could not be sent. Copy the link and pass it on instead.');
  return { delivered };
}

const has = (field: string) => ({ $gt: [`$${field}`, null] });
const countWhere = (...all: object[]) => ({ $sum: { $cond: [{ $and: all }, 1, 0] } });
const NOT_HERE = { $not: has('claimedBy') };

/** How many there are in each state, in one pass: a long list is slow to go through once for each. */
async function countRecords(campus: string) {
  const [found] = await AlumniRecord.aggregate<Record<'records' | 'joined' | 'invited' | 'noEmail' | 'wrongPerson' | 'askedToDelete', number>>([
    { $match: { campus } },
    { $group: {
      _id: null, records: { $sum: 1 }, joined: countWhere(has('claimedBy')), invited: countWhere(NOT_HERE, has('invitedAt')),
      noEmail: countWhere(NOT_HERE, { $eq: ['$email', ''] }), wrongPerson: countWhere(has('disputedAt')), askedToDelete: countWhere(has('erasureRequestedAt')),
    } },
    { $project: { _id: 0 } },
  ]);
  return found ?? { records: 0, joined: 0, invited: 0, noEmail: 0, wrongPerson: 0, askedToDelete: 0 };
}

/** The office's front page. */
export async function overview(campus: string) {
  const institute = await instituteFor(campus);
  const [records, members, listed, waiting, reported, looks, help, news, events] = await Promise.all([
    countRecords(campus),
    AlumniProfile.countDocuments({ campus }), directorySize(campus),
    JoinRequest.countDocuments({ campus, status: 'waiting' }), AlumniPost.countDocuments(isWaiting(campus)), looksWaiting(campus, 'alumni'),
    helpFigures(campus),
    AlumniPost.countDocuments({ campus, official: true }), AlumniEvent.countDocuments({ campus, status: { $ne: 'draft' } }),
  ]);
  return {
    counts: { ...records, members, listed, waiting, reported, looks, news, events },
    help,
    usage: await usageOf(institute),
    /** Its plan has run out, so nothing can be added. */
    limited: institute.limited,
    joinOpen: institute.alumniOffice.joinOpen, replyTo: institute.alumniOffice.replyTo, slug: institute.slug, college: institute.name,
    emailReady: institute.demo || env.emailConfigured,
    /** Without this, addresses that bounce are never noticed. */
    bouncesReady: institute.demo || Boolean(env.RESEND_WEBHOOK_SECRET),
  };
}
export type OfficeOverview = Awaited<ReturnType<typeof overview>>;
