import { ApiError } from '../api/errors';
import { busyBetween } from '../calendars/busy';
import { SESSION_TYPE_META, type SessionType } from '../constants';
import InterviewSlot from '../models/InterviewSlot';
import { giveBackRequest, monthStart, takeRequest } from '../sessions/allowance';
import { assertBookingCapacity } from '../sessions/rules';
import { serialiseSlot } from '../sessions/serialise';
import { announceBooking, populated } from '../sessions/service';
import { holdsFor, openTimes, overlaps, type Interval } from '../sessions/times';
import { DAY_MS } from '../time';
import { LEAD_MS, mentorFor } from './find';

const DAYS_AHEAD = 21;
/** So that asking, cancelling and asking again cannot be used to pester anyone. */
export const ASKS_PER_MENTOR_PER_MONTH = 3;

const lengthOf = (type: SessionType) => SESSION_TYPE_META[type].defaultMinutes;
const LIVE = { $in: ['available', 'booked'] as const };

async function sessionsOf(userId: string, from: Date, to: Date): Promise<Interval[]> {
  const rows = await InterviewSlot.find({ $or: [{ mentor: userId, status: LIVE }, { bookedBy: userId, status: 'booked' }], startAt: { $lt: to }, endAt: { $gt: from } })
    .select('startAt endAt').lean();
  return rows.map((row) => ({ start: row.startAt, end: row.endAt }));
}

/** When a mentor could be booked: their office hours, less what is taken here and in their own calendar. */
async function timesOf(offer: Awaited<ReturnType<typeof mentorFor>>['offer'], minutes: number, now: Date, only?: Date): Promise<Date[]> {
  const from = only ?? new Date(now.getTime() + LEAD_MS);
  const to = only ?? new Date(now.getTime() + DAYS_AHEAD * DAY_MS);
  if (only && (only.getTime() < now.getTime() + LEAD_MS - 60_000 || only.getTime() > now.getTime() + DAYS_AHEAD * DAY_MS)) return [];
  const until = new Date(to.getTime() + minutes * 60_000);
  const mentorId = String(offer.user);
  const [here, elsewhere] = await Promise.all([sessionsOf(mentorId, from, until), busyBetween(mentorId, from, until)]);
  return openTimes({ hours: offer.hours, timeZone: offer.timeZone, minutes, busy: [...here, ...elsewhere], from, to });
}

/** Times to offer a student, with a mark on those when they are already somewhere else. */
export async function availableTimes(student: { id: string; campus: string }, mentorId: string, type: SessionType, { ongoing = false, now = new Date() } = {}) {
  const { offer } = await mentorFor(student.campus, mentorId, { ongoing });
  const minutes = lengthOf(type);
  const times = (await timesOf(offer, minutes, now)).slice(0, 200);
  const last = times.at(-1);
  const own = last ? await sessionsOf(student.id, times[0], new Date(last.getTime() + minutes * 60_000)) : [];
  return times.map((start) => ({ at: start, clash: own.some((other) => overlaps({ start, end: new Date(start.getTime() + minutes * 60_000) }, other)) }));
}

interface Request {
  mentorId: string;
  startAt: Date;
  note: string;
}

async function reserve(student: { id: string; campus: string }, { mentorId, startAt, note }: Request, extra: { sessionType: SessionType; programme?: string; countedIn?: string }, now: Date) {
  const { offer } = await mentorFor(student.campus, mentorId, { ongoing: Boolean(extra.programme) });
  const minutes = lengthOf(extra.sessionType);
  const free = await timesOf(offer, minutes, now, startAt);
  if (!free.some((time) => time.getTime() === startAt.getTime())) throw ApiError.conflict('That time has gone. Pick another.');
  const endAt = new Date(startAt.getTime() + minutes * 60_000);
  try {
    const slot = await InterviewSlot.create({
      ...extra, origin: 'office_hours', mentor: mentorId, campus: student.campus, startAt, endAt, holds: holdsFor(startAt, endAt),
      meetingLink: offer.meetingLink, status: 'booked', bookedBy: student.id, bookedAt: now, bookingNote: note,
    });
    const booked = (await populated(String(slot._id)))!;
    await announceBooking(booked);
    return serialiseSlot(booked, student.id);
  } catch (error) {
    // The unique index on the hours held: someone else was a moment sooner.
    if ((error as { code?: number }).code === 11000) throw ApiError.conflict('Someone just took that time. Pick another.');
    throw error;
  }
}

/** Books a fifteen-minute chat. Counts towards what the mentor said they could take this month. */
export async function bookChat(student: { id: string; campus: string }, request: Request, now = new Date()) {
  if (request.mentorId === student.id) throw ApiError.badRequest('That is you.');
  const { offer, person } = await mentorFor(student.campus, request.mentorId);
  if (!offer.formats.includes('chat')) throw ApiError.conflict(`${person.name} is not offering chats.`);
  await assertBookingCapacity(student.id);

  const [lined, asked] = await Promise.all([
    InterviewSlot.exists({ mentor: request.mentorId, bookedBy: student.id, sessionType: 'career_chat', status: 'booked', endAt: { $gt: now } }),
    InterviewSlot.countDocuments({ mentor: request.mentorId, bookedBy: student.id, sessionType: 'career_chat', createdAt: { $gte: monthStart(now) } }),
  ]);
  if (lined) throw ApiError.conflict(`You already have a chat with ${person.name} coming up.`);
  if (asked >= ASKS_PER_MENTOR_PER_MONTH) throw askedEnough(person.name);

  const countedIn = await takeRequest(request.mentorId, student.campus, offer.monthlyLimit, now);
  if (!countedIn) throw full(person.name);
  try {
    return await reserve(student, request, { sessionType: 'career_chat', countedIn }, now);
  } catch (error) {
    await giveBackRequest(request.mentorId, student.campus, countedIn);
    throw error;
  }
}

/** A meeting inside a programme. Already agreed to, so it uses up nothing. */
export const bookCheckIn = (student: { id: string; campus: string }, programme: string, request: Request, now = new Date()) =>
  reserve(student, request, { sessionType: 'check_in', programme }, now);

export const full = (name: string) => new ApiError(409, 'mentor_full', `${name} has all the requests they can take this month. Places open again on the 1st.`);
export const askedEnough = (name: string) => ApiError.conflict(`You have asked ${name} enough times this month. Try someone else.`);
