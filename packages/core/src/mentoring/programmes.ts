import { Types } from 'mongoose';
import { ApiError } from '../api/errors';
import InterviewSlot from '../models/InterviewSlot';
import MentoringProgramme, { type IMentoringProgramme } from '../models/MentoringProgramme';
import User from '../models/User';
import { notify, type NotifyInput } from '../notifications';
import { giveBackRequest, monthStart, takeRequest } from '../sessions/allowance';
import type { Place } from '../sessions/origins';
import { MENTEE_FIELDS, MENTOR_FIELDS, serialiseSlot } from '../sessions/serialise';
import { askedEnough, ASKS_PER_MENTOR_PER_MONTH, availableTimes, bookCheckIn, full } from './booking';
import { mentorFor } from './find';
import { mayMove, PROGRAMME_MOVES, type ProgrammeMove, type ProgrammeSide } from './states';

/** Enough to get to know two people; more is collecting. */
const MAX_LIVE_PER_STUDENT = 2;
const MAX_GOALS = 8;
const MAX_CHECK_INS = 60;

interface Person {
  id: string;
  name: string;
  campus: string;
}

export const programmePlace = (side: ProgrammeSide, id: string): Place =>
  side === 'mentor' ? { app: 'alumni', href: `/help/programmes/${id}` } : { app: 'student', href: `/mentors/programmes/${id}` };

const other = (side: ProgrammeSide): ProgrammeSide => (side === 'mentor' ? 'student' : 'mentor');

/** Tells the other side something happened. */
async function tell(programme: Pick<IMentoringProgramme, '_id' | 'mentor' | 'student'>, to: ProgrammeSide, message: Pick<NotifyInput, 'title' | 'body'>): Promise<void> {
  const id = String(programme._id);
  await notify({ ...message, ...programmePlace(to, id), kind: 'programme', user: programme[to], actor: programme[other(to)], entityType: 'programme', entity: id });
}

/** The programme, and which side of it this person is on. Anyone else learns nothing, not even that it exists. */
async function mine(person: Person, id: string) {
  const programme = await MentoringProgramme.findOne({ _id: id, campus: person.campus, $or: [{ mentor: person.id }, { student: person.id }] }).lean<IMentoringProgramme>();
  if (!programme) throw ApiError.notFound('That programme does not exist.');
  const side: ProgrammeSide = String(programme.mentor) === person.id ? 'mentor' : 'student';
  return { programme, side };
}

async function underWay(person: Person, id: string, side?: ProgrammeSide) {
  const found = await mine(person, id);
  if (side && found.side !== side) throw ApiError.forbidden(`Only the ${side} can do that.`);
  if (found.programme.status !== 'active') throw ApiError.conflict('This programme is not under way.');
  return found;
}

export async function requestProgramme(student: Person, input: { mentorId: string; message: string; goals: string[]; months: number }): Promise<{ id: string }> {
  if (input.mentorId === student.id) throw ApiError.badRequest('That is you.');
  const { offer, person } = await mentorFor(student.campus, input.mentorId);
  if (!offer.formats.includes('programme')) throw ApiError.conflict(`${person.name} is not taking on programmes.`);
  const live = await MentoringProgramme.find({ student: student.id, live: true }).select('mentor').lean();
  if (live.some((programme) => String(programme.mentor) === input.mentorId)) throw ApiError.conflict(`You have already asked ${person.name}.`);
  if (live.length >= MAX_LIVE_PER_STUDENT) throw ApiError.conflict(`You can have ${MAX_LIVE_PER_STUDENT} programmes at a time. Finish or withdraw one first.`);

  if ((await MentoringProgramme.countDocuments({ student: student.id, mentor: input.mentorId, createdAt: { $gte: monthStart() } })) >= ASKS_PER_MENTOR_PER_MONTH) throw askedEnough(person.name);

  const countedIn = await takeRequest(input.mentorId, student.campus, offer.monthlyLimit);
  if (!countedIn) throw full(person.name);
  try {
    const programme = await MentoringProgramme.create({
      campus: student.campus, mentor: input.mentorId, student: student.id, live: true, countedIn,
      months: input.months, message: input.message, goals: input.goals.map((text) => ({ text })),
    });
    await tell(programme, 'mentor', { title: `${student.name} asked you to mentor them`, body: input.message.slice(0, 160) });
    return { id: String(programme._id) };
  } catch (error) {
    await giveBackRequest(input.mentorId, student.campus, countedIn);
    if ((error as { code?: number }).code === 11000) throw ApiError.conflict(`You have already asked ${person.name}.`);
    throw error;
  }
}

/** What the other side is told about each move. */
const NEWS: Record<ProgrammeMove, (name: string, reason: string) => Pick<NotifyInput, 'title' | 'body'>> = {
  accept: (name) => ({ title: `${name} said yes to mentoring you`, body: 'Book a first check-in and agree what you want out of it.' }),
  decline: (name, reason) => ({ title: `${name} cannot take this on right now`, body: reason || 'It is about their time, not about you. Someone else may be free.' }),
  withdraw: (name) => ({ title: `${name} withdrew their mentoring request` }),
  finish: (name) => ({ title: `${name} finished your mentoring programme`, body: 'Say how it went. It takes a minute.' }),
};

export async function moveProgramme(person: Person, id: string, move: ProgrammeMove, reason = ''): Promise<void> {
  const { programme, side } = await mine(person, id);
  if (!mayMove(move, side, programme.status)) throw ApiError.conflict('That is no longer possible here.');
  const { to } = PROGRAMME_MOVES[move];
  const now = new Date();
  const dueAt = new Date(now);
  dueAt.setUTCMonth(dueAt.getUTCMonth() + programme.months);
  const moved = await MentoringProgramme.updateOne(
    { _id: id, status: programme.status },
    { $set: { status: to, ...(to === 'active' ? { startedAt: now, dueAt } : { endedAt: now }) }, ...(to === 'active' ? {} : { $unset: { live: 1 } }) }
  );
  if (moved.modifiedCount === 0) throw ApiError.conflict('That just changed. Look again.');
  if (move === 'withdraw' && programme.countedIn) await giveBackRequest(String(programme.mentor), programme.campus, programme.countedIn);
  await tell(programme, other(side), NEWS[move](person.name, reason));
}

export async function addGoal(person: Person, id: string, text: string): Promise<void> {
  await underWay(person, id);
  const added = await MentoringProgramme.updateOne({ _id: id, [`goals.${MAX_GOALS - 1}`]: { $exists: false } }, { $push: { goals: { text } } });
  if (added.modifiedCount === 0) throw ApiError.conflict(`${MAX_GOALS} goals is plenty. Finish or remove one first.`);
}

export async function setGoal(person: Person, id: string, goalId: string, change: 'done' | 'not_done' | 'remove'): Promise<void> {
  await underWay(person, id);
  const _id = new Types.ObjectId(goalId);
  if (change === 'remove') await MentoringProgramme.updateOne({ _id: id }, { $pull: { goals: { _id } } });
  else await MentoringProgramme.updateOne({ _id: id, 'goals._id': _id }, change === 'done' ? { $set: { 'goals.$.doneAt': new Date() } } : { $unset: { 'goals.$.doneAt': 1 } });
}

export async function checkIn(student: Person, id: string, note: string): Promise<void> {
  const { programme } = await underWay(student, id, 'student');
  const added = await MentoringProgramme.updateOne({ _id: id, [`checkIns.${MAX_CHECK_INS - 1}`]: { $exists: false } }, { $push: { checkIns: { note, at: new Date() } } });
  if (added.modifiedCount === 0) throw ApiError.conflict('This programme has had a lot of check-ins. Finish it and start another.');
  await tell(programme, 'mentor', { title: `${student.name} checked in`, body: note.slice(0, 160) });
}

export async function replyTo(mentor: Person, id: string, checkInId: string, reply: string): Promise<void> {
  const { programme } = await underWay(mentor, id, 'mentor');
  const saved = await MentoringProgramme.updateOne(
    { _id: id, checkIns: { $elemMatch: { _id: new Types.ObjectId(checkInId), repliedAt: { $exists: false } } } },
    { $set: { 'checkIns.$.reply': reply, 'checkIns.$.repliedAt': new Date() } }
  );
  if (saved.modifiedCount === 0) throw ApiError.conflict('You have already answered that one.');
  await tell(programme, 'student', { title: `${mentor.name} answered your check-in`, body: reply.slice(0, 160) });
}

export async function reviewProgramme(person: Person, id: string, input: { score: number; comment: string }): Promise<void> {
  const { programme, side } = await mine(person, id);
  if (programme.status !== 'ended') throw ApiError.conflict('Say how it went once it is finished.');
  const saved = await MentoringProgramme.updateOne({ _id: id, [`reviews.${side}`]: { $exists: false } }, { $set: { [`reviews.${side}`]: { ...input, at: new Date() } } });
  if (saved.modifiedCount === 0) throw ApiError.conflict('You have already said how it went.');
  await tell(programme, other(side), { title: `${person.name} said how your programme went`, body: input.comment.slice(0, 160) });
}

export async function programmeTimes(student: Person, id: string) {
  const { programme } = await underWay(student, id, 'student');
  return availableTimes(student, String(programme.mentor), 'check_in', { ongoing: true });
}
export async function meet(student: Person, id: string, input: { startAt: Date; note: string }) {
  const { programme } = await underWay(student, id, 'student');
  if (await InterviewSlot.exists({ programme: id, status: 'booked', startAt: { $gt: new Date() } })) throw ApiError.conflict('You already have a check-in booked. Have that one first.');
  return bookCheckIn(student, id, { ...input, mentorId: String(programme.mentor) });
}

const shape = (programme: IMentoringProgramme, side: ProgrammeSide, names: ReadonlyMap<string, { name: string; image: string }>) => ({
  _id: String(programme._id), side, status: programme.status, months: programme.months, message: programme.message,
  with: { _id: String(programme[other(side)]), ...(names.get(String(programme[other(side)])) ?? { name: 'Someone who has left', image: '' }) },
  goals: programme.goals.map(({ _id, text, doneAt }) => ({ _id: String(_id), text, doneAt: doneAt ?? null })),
  checkIns: programme.checkIns.map(({ _id, note, at, reply, repliedAt }) => ({ _id: String(_id), note, at, reply, repliedAt: repliedAt ?? null })).reverse(),
  startedAt: programme.startedAt ?? null, dueAt: programme.dueAt ?? null, endedAt: programme.endedAt ?? null, createdAt: programme.createdAt,
  myReview: programme.reviews?.[side] ?? null, theirReview: programme.reviews?.[other(side)] ?? null,
});
export type ProgrammeView = ReturnType<typeof shape>;

async function namesOf(ids: readonly unknown[]) {
  const people = await User.find({ _id: { $in: ids as string[] } }).select('name image').lean();
  return new Map(people.map((person) => [String(person._id), { name: person.name, image: person.image ?? '' }]));
}

export async function myProgrammes(person: Person, side: ProgrammeSide): Promise<ProgrammeView[]> {
  const rows = await MentoringProgramme.find({ campus: person.campus, [side]: person.id }).sort({ createdAt: -1 }).limit(100).lean<IMentoringProgramme[]>();
  const names = await namesOf(rows.map((row) => row[other(side)]));
  return rows.map((row) => shape(row, side, names));
}

export async function programmePage(person: Person, id: string) {
  const { programme, side } = await mine(person, id);
  const [names, meetings] = await Promise.all([
    namesOf([programme[other(side)]]),
    InterviewSlot.find({ programme: id }).sort({ startAt: -1 }).limit(50).populate('mentor', MENTOR_FIELDS).populate('bookedBy', MENTEE_FIELDS).lean(),
  ]);
  return { programme: shape(programme, side, names), meetings: meetings.map((slot) => serialiseSlot(slot, person.id)) };
}
