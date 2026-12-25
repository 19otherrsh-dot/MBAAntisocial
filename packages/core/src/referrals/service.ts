import { z } from 'zod';
import type { Actor } from '../api/handler';
import { ApiError } from '../api/errors';
import { recordAudit } from '../audit';
import { companyKeyOf } from '../company';
import { ROLE_TRACKS, type RoleTrack } from '../constants';
import { BYLINE, membersOf, seenFrom } from '../membership/access';
import AlumniProfile from '../models/AlumniProfile';
import { CvFile, ReferralOpening, ReferralRequest, type IReferralOpening, type IReferralRequest } from '../models/Referral';
import User from '../models/User';
import { notify } from '../notifications';
import { apartFrom } from '../safety/blocks';
import { helpGivenBy } from '../reputation/help';
import { httpsLink } from '../routes/schemas';
import { releaseCopy } from './cvs';
import type { Place } from '../sessions/origins';
import { DAY_MS, endOfDay } from '../time';
import { mayBecome, nextFor, REFERRAL_STATUS_META, REFERRAL_STATUSES, type ReferralSide, type ReferralStatus } from './states';

/** Requests a student may have waiting at once. It makes each one worth writing properly. */
export const MAX_WAITING = 5;
const MAX_OPEN_PER_ALUM = 10;
const MAX_DAYS_OPEN = 90;

export const PLACES: Record<ReferralSide, Place> = { author: { app: 'alumni', href: '/help/referrals' }, student: { app: 'student', href: '/referrals?view=mine' } };

export const openingSchema = z.object({
  title: z.string().trim().min(3, 'Say what the job is.').max(120),
  company: z.string().trim().min(2, 'Say where it is.').max(80),
  track: z.enum(ROLE_TRACKS),
  location: z.string().trim().max(80).default(''),
  description: z.string().trim().min(20, 'Say a little more, so the right people ask.').max(2000),
  link: z.union([z.literal(''), httpsLink]).default(''),
  closesAt: z.coerce.date().transform((date) => endOfDay(date))
    .refine((date) => date.getTime() > Date.now(), 'Pick a day that has not passed.')
    .refine((date) => date.getTime() < Date.now() + (MAX_DAYS_OPEN + 1) * DAY_MS, `Pick a day within ${MAX_DAYS_OPEN} days.`),
  limit: z.number().int().min(1, 'Allow at least one.').max(50, 'Fifty is the most.').default(10),
});
export type OpeningInput = z.infer<typeof openingSchema>;

type Who = Pick<Actor, 'id' | 'name' | 'campus'>;
const isOpen = (now = new Date()) => ({ closedAt: { $exists: false }, closesAt: { $gt: now } });

export async function postOpening(author: Who, input: OpeningInput): Promise<{ id: string }> {
  if ((await ReferralOpening.countDocuments({ author: author.id, ...isOpen() })) >= MAX_OPEN_PER_ALUM) throw ApiError.conflict(`You have ${MAX_OPEN_PER_ALUM} open already. Close one first.`);
  const companyKey = companyKeyOf(input.company);
  if (!companyKey) throw ApiError.unprocessable('Some fields need fixing.', { company: 'Write the company’s name.' });
  const opening = await ReferralOpening.create({ ...input, companyKey, author: author.id, campus: author.campus });
  return { id: String(opening._id) };
}

/** Closed by its author. Requests already made carry on. */
export async function closeOpening(author: Who, id: string): Promise<void> {
  const { modifiedCount } = await ReferralOpening.updateOne({ _id: id, campus: author.campus, author: author.id, closedAt: { $exists: false } }, { $set: { closedAt: new Date() } });
  if (!modifiedCount) throw ApiError.notFound('That opening is already closed, or is not yours.');
}

/** Taken down by the college's staff, which goes on the record. */
export async function takeDownOpening(actor: Actor, id: string): Promise<void> {
  const opening = await ReferralOpening.findOneAndUpdate({ _id: id, campus: actor.campus, closedAt: { $exists: false } }, { $set: { closedAt: new Date() } }).lean();
  if (!opening) throw ApiError.notFound('That opening is already closed.');
  await recordAudit({ actor, action: 'content.hidden', target: { type: 'referral_opening', id, label: opening.title }, detail: { reason: 'Referral opening taken down by staff' } });
}

/** What students of a college can see right now, for the staff who answer for it. */
export async function currentOpenings(campus: string) {
  const rows = await ReferralOpening.find({ campus, ...isOpen() }).sort({ createdAt: -1 }).limit(100).lean<IReferralOpening[]>();
  const authors = await User.find({ _id: { $in: rows.map((row) => row.author) } }).select('name').lean();
  const names = new Map(authors.map((author) => [String(author._id), author.name]));
  return rows.map((row) => ({ ...shape(row), author: names.get(String(row.author)) ?? 'Someone who has left' }));
}
export type CurrentOpening = Awaited<ReturnType<typeof currentOpenings>>[number];

const shape = (opening: IReferralOpening, now = new Date()) => ({
  _id: String(opening._id), title: opening.title, company: opening.company, companyKey: opening.companyKey, track: opening.track, location: opening.location,
  description: opening.description, link: opening.link, closesAt: opening.closesAt, createdAt: opening.createdAt,
  open: !opening.closedAt && opening.closesAt > now, limit: opening.limit, asked: opening.asked,
});

async function authorsOf(campus: string, ids: readonly unknown[]) {
  const [people, profiles, help] = await Promise.all([
    User.find({ _id: { $in: ids as string[] }, ...membersOf(campus, { active: true }) }).select('name image').lean(),
    AlumniProfile.find({ campus, user: { $in: ids as string[] } }).select('user programme gradYear').lean(),
    helpGivenBy(campus, ids.map(String)),
  ]);
  return new Map(people.map((person) => {
    const id = String(person._id);
    const profile = profiles.find((entry) => String(entry.user) === id);
    return [id, { _id: id, name: person.name, image: person.image ?? '', from: profile ? [profile.programme, `class of ${profile.gradYear}`].filter(Boolean).join(', ') : '', help: help.get(id)! }];
  }));
}

/** The board, as a student sees it. */
export async function board(student: Who, search: { q?: string; track?: RoleTrack; page: number }) {
  const limit = 20;
  const pattern = search.q ? new RegExp(search.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') : null;
  const filter = {
    campus: student.campus, author: { $nin: await apartFrom(student.id) }, ...isOpen(), ...(search.track ? { track: search.track } : {}),
    ...(pattern ? { $or: [{ title: pattern }, { company: pattern }, { location: pattern }] } : {}),
  };
  const [rows, total] = await Promise.all([
    ReferralOpening.find(filter).sort({ createdAt: -1 }).skip((search.page - 1) * limit).limit(limit).lean<IReferralOpening[]>(),
    ReferralOpening.countDocuments(filter),
  ]);
  const [authors, own] = await Promise.all([
    authorsOf(student.campus, rows.map((row) => row.author)),
    ReferralRequest.find({ student: student.id, opening: { $in: rows.map((row) => row._id) } }).select('opening status').lean(),
  ]);
  return {
    // Posts by someone who has since been suspended go with them.
    openings: rows.filter((row) => authors.has(String(row.author))).map(({ author, ...row }) => {
      const { asked, limit: most, ...opening } = shape({ author, ...row });
      return { ...opening, full: asked >= most, author: authors.get(String(author))!, myStatus: own.find((request) => request.opening.equals(row._id))?.status ?? null };
    }),
    total, hasMore: total > search.page * limit,
  };
}

export async function askForReferral(student: Who, openingId: string, input: { note: string; cv: string }): Promise<{ id: string }> {
  const waiting = await ReferralRequest.countDocuments({ student: student.id, status: { $in: ['asked', 'accepted'] } });
  if (waiting >= MAX_WAITING) throw ApiError.conflict(`You have ${MAX_WAITING} requests waiting. Give those a chance first.`);
  const file = await CvFile.findOne({ _id: input.cv, user: student.id }).select('name').lean();
  if (!file) throw ApiError.unprocessable('Some fields need fixing.', { cv: 'Pick one of your CVs.' });
  if (await ReferralRequest.exists({ opening: openingId, student: student.id })) throw ApiError.conflict('You have already asked about this one.');

  // Takes a place and finds the opening in one go, so it can never have more requests than it allows.
  const apart = await apartFrom(student.id);
  const opening = await ReferralOpening.findOneAndUpdate(
    { _id: openingId, campus: student.campus, author: { $nin: [student.id, ...apart] }, ...isOpen(), $expr: { $lt: ['$asked', '$limit'] } },
    { $inc: { asked: 1 } }
  ).lean<IReferralOpening>();
  if (!opening) {
    if (await ReferralOpening.exists({ _id: openingId, campus: student.campus, author: { $nin: apart }, ...isOpen() })) throw ApiError.conflict('This one has all the requests it can take.');
    throw ApiError.notFound('That opening has closed.');
  }
  try {
    const request = await ReferralRequest.create({
      campus: student.campus, opening: openingId, author: opening.author, student: student.id, note: input.note, cv: file._id, cvName: file.name,
      history: [{ status: 'asked', by: student.id, at: new Date() }],
    });
    await notify({
      user: opening.author, actor: student.id, kind: 'referral', ...PLACES.author, entityType: 'referral', entity: String(request._id),
      title: `${student.name} asked for a referral: ${opening.title}`, body: input.note.slice(0, 160),
    });
    return { id: String(request._id) };
  } catch (error) {
    await ReferralOpening.updateOne({ _id: openingId, asked: { $gt: 0 } }, { $inc: { asked: -1 } });
    if ((error as { code?: number }).code === 11000) throw ApiError.conflict('You have already asked about this one.');
    throw error;
  }
}

/** What the other person is told. Only the changes worth hearing about. */
const NEWS: Partial<Record<ReferralStatus, (who: string, job: string) => string>> = {
  accepted: (who, job) => `${who} will refer you for ${job}`,
  declined: (who, job) => `${who} cannot refer you for ${job}`,
  referred: (who, job) => `${who} has referred you for ${job}`,
  interviewing: (_, job) => `Now interviewing: ${job}`,
  offer: (_, job) => `An offer came of it: ${job}`,
  not_selected: (_, job) => `Not selected this time: ${job}`,
  withdrawn: (who, job) => `${who} withdrew their request for ${job}`,
};

export async function moveRequest(person: Who, id: string, to: ReferralStatus, note: string): Promise<void> {
  const request = await ReferralRequest.findOne({ _id: id, campus: person.campus, $or: [{ author: person.id }, { student: person.id }] }).lean<IReferralRequest>();
  if (!request) throw ApiError.notFound('That request does not exist.');
  const side: ReferralSide = String(request.author) === person.id ? 'author' : 'student';
  if (!mayBecome(request.status, to, side)) throw ApiError.conflict('That is no longer possible here.');
  const moved = await ReferralRequest.updateOne(
    { _id: id, status: request.status },
    { $set: { status: to, ...(to === 'referred' ? { referredAt: new Date() } : {}) }, $push: { history: { status: to, by: person.id, note, at: new Date() } } }
  );
  if (moved.modifiedCount === 0) throw ApiError.conflict('That just changed. Look again.');
  if (!REFERRAL_STATUS_META[to].cv) await releaseCopy(request.cv);
  // Someone else may have the place if nobody had looked at this one yet.
  if (to === 'withdrawn' && request.status === 'asked') await ReferralOpening.updateOne({ _id: request.opening, asked: { $gt: 0 } }, { $inc: { asked: -1 } });

  const opening = await ReferralOpening.findById(request.opening).select('title company').lean();
  const others: ReferralSide = side === 'author' ? 'student' : 'author';
  const title = NEWS[to]?.(person.name, opening ? `${opening.title} at ${opening.company}` : 'an opening');
  if (title) {
    await notify({ user: request[others], actor: person.id, kind: 'referral', ...PLACES[others], entityType: 'referral', entity: id, title, body: note });
  }
}

const requestShape = (request: IReferralRequest, side: ReferralSide) => ({
  _id: String(request._id), status: request.status, note: request.note, createdAt: request.createdAt, updatedAt: request.updatedAt,
  history: request.history.map(({ status, note, at }) => ({ status, note, at })),
  next: nextFor(request.status, side),
  cv: request.cv && (side === 'student' || REFERRAL_STATUS_META[request.status].cv) ? { _id: String(request.cv), name: request.cvName } : null,
});

export async function myRequests(student: Who) {
  const rows = await ReferralRequest.find({ student: student.id, campus: student.campus }).sort({ updatedAt: -1 }).limit(100).lean<IReferralRequest[]>();
  const [openings, authors] = await Promise.all([
    ReferralOpening.find({ _id: { $in: rows.map((row) => row.opening) } }).lean<IReferralOpening[]>(),
    authorsOf(student.campus, rows.map((row) => row.author)),
  ]);
  return rows.map((row) => {
    const opening = openings.find((entry) => entry._id.equals(row.opening));
    return {
      ...requestShape(row, 'student'),
      opening: opening ? { title: opening.title, company: opening.company, companyKey: opening.companyKey } : { title: 'An opening that is gone', company: '', companyKey: '' },
      author: authors.get(String(row.author))?.name ?? 'Someone who has left',
    };
  });
}
export type MyRequest = Awaited<ReturnType<typeof myRequests>>[number];

/** An alum's own openings, with who has asked about each. */
export async function myOpenings(author: Who) {
  const rows = await ReferralOpening.find({ author: author.id, campus: author.campus }).sort({ createdAt: -1 }).limit(50).lean<IReferralOpening[]>();
  const requests = await ReferralRequest.find({ opening: { $in: rows.map((row) => row._id) }, status: { $ne: 'withdrawn' } })
    .sort({ createdAt: 1 }).limit(1000).lean<IReferralRequest[]>();
  const students = await User.find({ _id: { $in: requests.map((request) => request.student) } }).select(`name image specializations ${BYLINE}`).lean();
  const byId = new Map(seenFrom(author.campus, students).map((student) => [String(student._id), student]));
  return rows.map((row) => ({
    ...shape(row),
    requests: requests.filter((request) => request.opening.equals(row._id)).map((request) => {
      const student = byId.get(String(request.student));
      return {
        ...requestShape(request, 'author'),
        student: { _id: String(request.student), name: student?.name ?? 'Someone who has left', image: student?.image ?? '', batch: student?.batch ?? '' },
      };
    }),
  }));
}
export type MyOpening = Awaited<ReturnType<typeof myOpenings>>[number];
export type BoardOpening = Awaited<ReturnType<typeof board>>['openings'][number];
export const statusSchema = z.object({ status: z.enum(REFERRAL_STATUSES), note: z.string().trim().max(500).default('') });

