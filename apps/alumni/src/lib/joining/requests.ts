import { Types } from 'mongoose';
import { acceptAlum } from '@campus/core/alumni/accept';
import { gradYearOf } from '@campus/core/alumni/batch';
import { keysOf } from '@campus/core/alumni/identity';
import { findOnList } from '@campus/core/alumni/matching';
import { ApiError } from '@campus/core/api/errors';
import type { Actor } from '@campus/core/api/handler';
import { recordAudit } from '@campus/core/audit';
import { env } from '@campus/core/env';
import { institutes, instituteFor, type Institute } from '@campus/core/institutes/directory';
import { membershipAt } from '@campus/core/membership/access';
import AlumniRecord, { type IAlumniRecord } from '@campus/core/models/AlumniRecord';
import JoinRequest, { type IJoinRequest } from '@campus/core/models/JoinRequest';
import User from '@campus/core/models/User';
import { openLink, peekLink, signLink } from '@campus/core/security/signed';
import type { Member } from '../member';
import { sendAlreadyMember, sendClaimLink, sendConfirmRequest, sendWelcome } from './letters';

/**
 * Asking to join, for people without a personal link: they scanned the QR
 * code, or signed up before the alumni app existed.
 *
 * Only a mailbox the college already has on its list lets someone in by
 * itself. Everyone else waits for batchmates or staff, and has no account
 * until then.
 */
export interface Details {
  name: string;
  email: string;
  gradYear: number;
  programme: string;
  rollNumber: string;
  note: string;
}

const CONFIRM_DAYS = 7;
/** How many batchmates it takes: fewer when what the person wrote also matches the college's list. */
export const vouchesNeeded = (request: Pick<IJoinRequest, 'record'>) => (request.record ? 1 : 2);

/** The college behind a join page, if it is taking requests. */
export async function joinableCollege(slug: string): Promise<Institute | null> {
  const institute = (await institutes.list()).find((entry) => entry.slug === slug);
  return institute?.status === 'active' && institute.apps.alumni && institute.alumniOffice.joinOpen ? institute : null;
}

async function likelyRecord(campus: string, details: Details): Promise<Types.ObjectId | undefined> {
  return (await findOnList(campus, details, false))?.record._id;
}

/** Saves a request, or updates the one they already have. One whose address is confirmed cannot be rewritten by whoever types that address next. */
async function save(campus: string, details: Details, also: Partial<IJoinRequest> = {}): Promise<IJoinRequest> {
  const existing = await JoinRequest.findOne({ campus, email: details.email, status: 'waiting' }).lean<IJoinRequest>();
  if (existing?.emailConfirmedAt && !also.user) return existing;
  const record = await likelyRecord(campus, details);
  const doc = await JoinRequest.findOneAndUpdate(
    { campus, email: details.email, status: 'waiting' },
    // Whoever vouched did so for what it said before.
    { $set: { ...details, ...also, vouches: [], doubts: [], ...(record ? { record } : {}) }, ...(record ? {} : { $unset: { record: 1 } }) },
    { upsert: true, returnDocument: 'after', runValidators: true, setDefaultsOnInsert: true }
  ).lean<IJoinRequest>();
  return doc!;
}

/**
 * Takes a request from the public page. Whatever is found, the answer is the
 * same and the rest arrives by email, so the page cannot be used to learn who
 * is on a college's list. Returns whether to look for an email at all.
 */
export async function requestToJoin(slug: string, details: Details): Promise<{ emailed: boolean }> {
  const institute = await joinableCollege(slug);
  if (!institute) throw ApiError.notFound('This college is not taking requests right now.');
  if (!env.emailConfigured) {
    await save(institute.key, details);
    return { emailed: false };
  }

  const user = await User.findOne({ email: details.email }).select('name campus batch portal course department years year senior role memberships createdAt').lean();
  const membership = user && membershipAt(user, institute.key);
  if (membership && (membership.role !== 'alumni' ? membership.role !== 'student' : true)) {
    await sendAlreadyMember(institute, details.email, user.name, `${env.APP_URL}/login`);
    return { emailed: true };
  }
  // Sending the link to the address on the list is what proves the person can read it.
  const match = await findOnList(institute.key, details, true);
  if (match?.strength === 'proof') {
    await sendClaimLink(institute, match.record);
    return { emailed: true };
  }
  const request = await save(institute.key, details);
  const expires = Math.floor(Date.now() / 1000) + CONFIRM_DAYS * 86_400;
  const token = signLink('join-request', [String(request._id), String(expires)], request.email);
  await sendConfirmRequest(institute, details.email, `${env.APP_URL}/claim?request=${token}`);
  return { emailed: true };
}

/** The person followed the link, so the address is theirs and others can be asked about them. */
export async function confirmRequest(token: string): Promise<{ college: string }> {
  const stale = ApiError.notFound('This link has expired. Ask to join again.');
  const [id = ''] = peekLink(token) ?? [];
  const request = /^[0-9a-f]{24}$/.test(id) ? await JoinRequest.findById(id).lean<IJoinRequest>() : null;
  const parts = request && openLink('join-request', token, request.email);
  if (!request || !parts || Number(parts[1]) * 1000 < Date.now()) throw stale;
  if (!request.emailConfirmedAt) await JoinRequest.updateOne({ _id: request._id }, { $set: { emailConfirmedAt: new Date() } });
  return { college: (await instituteFor(request.campus)).name };
}

/* ───────────────── People who had an account already ───────────────── */

export async function ownRequest(actor: Actor) {
  const request = await JoinRequest.findOne({ campus: actor.campus, user: actor.id }).sort({ createdAt: -1 }).lean<IJoinRequest>();
  return {
    status: request?.status ?? null,
    gradYear: request?.gradYear ?? gradYearOf(actor.batch),
    programme: request?.programme ?? '',
    rollNumber: request?.rollNumber ?? '',
    note: request?.note ?? '',
  };
}

export async function requestAsMember(actor: Actor, details: Omit<Details, 'name' | 'email'>): Promise<void> {
  if (actor.isVerified) throw ApiError.conflict('You are already confirmed.');
  const user = await User.findById(actor.id).select('emailVerifiedAt').lean();
  await save(actor.campus, { ...details, name: actor.name, email: actor.email }, {
    user: new Types.ObjectId(actor.id),
    ...(user?.emailVerifiedAt ? { emailConfirmedAt: user.emailVerifiedAt } : {}),
  });
}

/* ───────────────── Batchmates ───────────────── */

/** Someone who got in on others' word cannot pass it on, so one mistake does not become many. */
const mayVouch = (member: Member) => member.profile !== null && member.profile.joinedVia !== 'vouched';

const toAsk = (member: Member) => {
  const me = new Types.ObjectId(member.actor.id);
  return {
    campus: member.actor.campus, status: 'waiting' as const, gradYear: member.profile!.gradYear, emailConfirmedAt: { $exists: true },
    'vouches.by': { $ne: me }, doubts: { $ne: me }, user: { $ne: me },
  };
};

/** People from the viewer's batch waiting to be recognised. Says nothing about how to reach them. */
export async function waitingInBatch(member: Member) {
  if (!mayVouch(member)) return [];
  const rows = await JoinRequest.find(toAsk(member)).sort({ createdAt: 1 }).limit(10).lean<IJoinRequest[]>();
  return rows.map((row) => ({ id: String(row._id), name: row.name, programme: row.programme, gradYear: row.gradYear, note: row.note }));
}

export async function vouch(member: Member, id: string, known: boolean): Promise<void> {
  const gone = ApiError.notFound('Someone has already answered for them. Thank you.');
  if (!mayVouch(member)) throw ApiError.forbidden('Only confirmed members of the same batch can vouch.');
  const by = new Types.ObjectId(member.actor.id);
  const request = await JoinRequest.findOneAndUpdate(
    { ...toAsk(member), _id: id },
    known ? { $push: { vouches: { by, at: new Date() } } } : { $push: { doubts: by } },
    { returnDocument: 'after' }
  ).lean<IJoinRequest>();
  if (!request) throw gone;
  if (!known) return;
  await recordAudit({ actor: member.actor, action: 'alumni.vouched', target: { type: 'request', id, label: request.name } });
  // Someone a batchmate has doubted is for staff to decide.
  if (request.vouches.length >= vouchesNeeded(request) && request.doubts.length === 0) await letIn(request, 'vouched');
}

/* ───────────────── Deciding ───────────────── */

async function settle(request: IJoinRequest, status: 'approved' | 'declined', by?: Actor): Promise<void> {
  const settled = await JoinRequest.updateOne(
    { _id: request._id, status: 'waiting' },
    { $set: { status, decidedAt: new Date(), ...(by ? { decidedBy: new Types.ObjectId(by.id) } : {}) } }
  );
  if (settled.modifiedCount === 0) throw ApiError.conflict('Someone has already answered this request.');
}

/** The line on the list that their link will be for: the one they match, with the address they confirmed, or a new one. */
async function recordFor(request: IJoinRequest): Promise<IAlumniRecord> {
  const { campus, name, email, gradYear, programme, rollNumber } = request;
  const known = request.record && (await AlumniRecord.findOne({ _id: request.record, campus, claimedBy: { $exists: false } }).lean<IAlumniRecord>());
  if (known) {
    const next = { ...known, email };
    await AlumniRecord.updateOne({ _id: known._id }, { $set: { email, keys: keysOf(next) }, $unset: { disputedAt: 1 } });
    return next;
  }
  const fields = { name, email, gradYear, programme, rollNumber };
  return (await AlumniRecord.create({ ...fields, campus, keys: keysOf(fields), source: 'request' })).toObject();
}

/** Returns a link for staff to pass on when it could not be emailed. */
async function letIn(request: IJoinRequest, via: 'vouched' | 'office', by?: Actor): Promise<{ url: string | null }> {
  const institute = await instituteFor(request.campus);
  await settle(request, 'approved', by);
  try {
    if (!request.user) {
      const record = await recordFor(request);
      return { url: (await sendClaimLink(institute, record, `Hi ${request.name.split(' ')[0]}, your request to join was approved. This link is yours alone, and takes you straight in.`)).url };
    }
    const user = await User.findById(request.user).select('campus batch portal course department years year senior role memberships createdAt').lean();
    // An admin may have confirmed them from the student app in the meantime.
    if (user && !membershipAt(user, request.campus)?.alumniConfirmedAt) {
      const { name, email, gradYear, programme, rollNumber } = request;
      const known = request.record && (await AlumniRecord.exists({ _id: request.record, claimedBy: { $exists: false } }));
      await acceptAlum({
        campus: request.campus, userId: String(request.user), via,
        record: known ? { id: String(request.record) } : { name, email, gradYear, programme, rollNumber },
        ...(by ? { by } : {}),
      });
      await sendWelcome(institute, email, name, `${env.APP_URL}/home`);
    }
    return { url: null };
  } catch (error) {
    await JoinRequest.updateOne({ _id: request._id }, { $set: { status: 'waiting' }, $unset: { decidedAt: 1, decidedBy: 1 } });
    throw error;
  }
}

async function find(campus: string, id: string): Promise<IJoinRequest> {
  const request = await JoinRequest.findOne({ _id: id, campus, status: 'waiting' }).lean<IJoinRequest>();
  if (!request) throw ApiError.notFound('Someone has already answered this request.');
  return request;
}

const audit = (by: Actor, action: 'request.approved' | 'request.declined', request: IJoinRequest) =>
  recordAudit({ actor: by, action, target: { type: 'request', id: String(request._id), label: request.name }, detail: { gradYear: request.gradYear } });

export async function approve(by: Actor, id: string): Promise<{ url: string | null }> {
  const request = await find(by.campus, id);
  const result = await letIn(request, 'office', by);
  await audit(by, 'request.approved', request);
  return result;
}

export async function decline(by: Actor, id: string): Promise<void> {
  const request = await find(by.campus, id);
  await settle(request, 'declined', by);
  await audit(by, 'request.declined', request);
}

/** Everyone waiting, oldest first, with what the college's own list says about them. */
export async function queue(campus: string) {
  const rows = await JoinRequest.find({ campus, status: 'waiting' }).sort({ createdAt: 1 }).limit(100).populate('vouches.by doubts', 'name').lean();
  const records = new Map(
    (await AlumniRecord.find({ campus, _id: { $in: rows.flatMap((row) => (row.record ? [row.record] : [])) } }).lean<IAlumniRecord[]>()).map((record) => [String(record._id), record])
  );
  const names = (people: unknown[]) => people.map((person) => (person as { name?: string } | null)?.name ?? 'Someone who has left');
  return rows.map((row) => {
    const record = records.get(String(row.record));
    return {
      id: String(row._id), name: row.name, email: row.email, emailConfirmed: Boolean(row.emailConfirmedAt), gradYear: row.gradYear, programme: row.programme,
      rollNumber: row.rollNumber, note: row.note, at: row.createdAt, hasAccount: Boolean(row.user),
      vouchedBy: names(row.vouches.map((entry) => entry.by)), doubtedBy: names(row.doubts), vouchesNeeded: vouchesNeeded(row),
      onList: record ? { name: record.name, email: record.email, rollNumber: record.rollNumber, programme: record.programme, gradYear: record.gradYear, taken: Boolean(record.claimedBy) } : null,
    };
  });
}
export type QueueEntry = Awaited<ReturnType<typeof queue>>[number];
