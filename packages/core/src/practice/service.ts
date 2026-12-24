import { randomInt } from 'node:crypto';
import { z } from 'zod';
import type { Actor } from '../api/handler';
import { ApiError } from '../api/errors';
import { membersOf } from '../membership/access';
import { PracticeGroup, PracticeRating, type IPracticeGroup, type IPracticeRating } from '../models/Practice';
import User from '../models/User';
import { notifyMany } from '../notifications';
import { DAY_MS } from '../time';
import { formatDateTime } from '../utils';
import { EARLY_MS, endOf, KIND_META, markedBy, phaseAt, PRACTICE_KINDS, RATING_MS, statusOf } from './kinds';
import { TOPIC_BY_ID, topicsFor } from './topics';

type Who = Pick<Actor, 'id' | 'name' | 'campus'>;

/** Most someone may have coming up. Turning up to one beats signing up for six. */
const MAX_COMING = 4;
const MAX_DAYS_AHEAD = 30;

const when = z.coerce.date()
  .refine((date) => date.getTime() > Date.now() - 5 * 60_000, 'Pick a time that has not passed.')
  .refine((date) => date.getTime() < Date.now() + MAX_DAYS_AHEAD * DAY_MS, `Pick a time within ${MAX_DAYS_AHEAD} days.`);
const place = z.string().trim().min(3, 'Say where, or paste a meeting link.').max(300)
  .refine((value) => !/^[a-z][a-z0-9+.-]*:/i.test(value) || value.startsWith('https://'), 'Links must start with https://');

export const groupSchema = z.object({
  kind: z.enum(PRACTICE_KINDS),
  topic: z.discriminatedUnion('from', [
    z.object({ from: z.literal('library'), id: z.string().max(40) }),
    z.object({ from: z.literal('own'), title: z.string().trim().min(3, 'Write the topic.').max(160) }),
    z.object({ from: z.literal('surprise') }),
  ]),
  startsAt: when,
  minutes: z.number().int(),
  seats: z.number().int(),
  place,
}).superRefine((value, context) => {
  const meta = KIND_META[value.kind];
  const refuse = (path: string, message: string) => context.addIssue({ code: 'custom', path: [path], message });
  if (!meta.lengths.includes(value.minutes)) refuse('minutes', 'Pick one of the lengths offered.');
  if (value.seats < meta.seats.min || value.seats > meta.seats.max) refuse('seats', `Between ${meta.seats.min} and ${meta.seats.max} people.`);
  if (value.topic.from === 'library' && TOPIC_BY_ID.get(value.topic.id)?.kind !== value.kind) refuse('topic', 'Pick a topic from the list.');
  // Whoever runs a case needs the answers, so it has to be one that has them.
  if (value.topic.from === 'own' && meta.led) refuse('topic', 'Pick a case from the list.');
});
export type GroupInput = z.infer<typeof groupSchema>;
export const changeSchema = z.object({ startsAt: when, place });

const NOT_HERE = () => ApiError.notFound('That practice does not exist.');
const isIn = (group: Pick<IPracticeGroup, 'members'>, id: string) => group.members.some((member) => String(member.user) === id);
const isHost = (group: Pick<IPracticeGroup, 'host'>, id: string) => String(group.host) === id;
const mine = async (who: Who, id: string) => {
  const group = await PracticeGroup.findOne({ _id: id, campus: who.campus }).lean<IPracticeGroup>();
  if (!group) throw NOT_HERE();
  return group;
};
const nameOf = (group: Pick<IPracticeGroup, 'kind'>) => KIND_META[group.kind].label;

/** Not over, called off, or given up on. */
const coming = (now: Date) => ({ cancelledAt: { $exists: false }, startedAt: { $exists: false }, startsAt: { $gt: new Date(now.getTime() - 2 * 3_600_000) } });

async function assertRoom(who: Who, now: Date): Promise<void> {
  if ((await PracticeGroup.countDocuments({ 'members.user': who.id, ...coming(now) })) >= MAX_COMING) throw ApiError.conflict(`You have ${MAX_COMING} coming up already. Do one of those first.`);
}

/** Changes of plan also go by email, as they do for a booked session. */
async function tell(group: Pick<IPracticeGroup, '_id' | 'members'>, by: string, title: string, body = '', kind: 'practice' | 'slot_rescheduled' | 'slot_cancelled' = 'practice'): Promise<void> {
  const id = String(group._id);
  await notifyMany(group.members.map(({ user }) => ({ user, actor: by, kind, title, body, href: `/practice/${id}`, entityType: 'practice', entity: id })));
}

export async function createGroup(who: Who, { topic, ...input }: GroupInput, now = new Date()): Promise<{ id: string }> {
  await assertRoom(who, now);
  const title = topic.from === 'library' ? TOPIC_BY_ID.get(topic.id)!.title : topic.from === 'own' ? topic.title : '';
  const group = await PracticeGroup.create({ ...input, topicId: topic.from === 'library' ? topic.id : '', title, surprise: topic.from === 'surprise', campus: who.campus, host: who.id, members: [{ user: who.id }] });
  return { id: String(group._id) };
}

export async function joinGroup(who: Who, id: string, now = new Date()): Promise<void> {
  const group = await mine(who, id);
  if (isIn(group, who.id)) return;
  if (statusOf(group, now) !== 'open') throw ApiError.conflict('This one is not taking people any more.');
  await assertRoom(who, now);
  // Takes a place and checks there is one in a single step, so two people cannot have the last.
  const joined = await PracticeGroup.updateOne(
    { _id: id, 'members.user': { $ne: who.id }, startedAt: { $exists: false }, cancelledAt: { $exists: false }, $expr: { $lt: [{ $size: '$members' }, '$seats'] } },
    { $push: { members: { user: who.id, joinedAt: now } } }
  );
  if (joined.modifiedCount === 0) throw ApiError.conflict('This one is full.');
  await notifyMany([{ user: group.host, actor: who.id, kind: 'practice', title: `${who.name} joined your ${nameOf(group).toLowerCase()}`, body: formatDateTime(group.startsAt), href: `/practice/${id}`, entityType: 'practice', entity: id }]);
}

export async function leaveGroup(who: Who, id: string): Promise<void> {
  const group = await mine(who, id);
  if (isHost(group, who.id)) throw ApiError.conflict('You are running this one. Call it off instead, so the others know.');
  const left = await PracticeGroup.updateOne({ _id: id, startedAt: { $exists: false } }, { $pull: { members: { user: who.id } } });
  if (left.matchedCount === 0) throw ApiError.conflict('It has already begun.');
}

async function hosted(who: Who, id: string) {
  const group = await mine(who, id);
  if (!isHost(group, who.id)) throw ApiError.forbidden('Only the person running it can do that.');
  return group;
}

export async function changeGroup(who: Who, id: string, change: z.infer<typeof changeSchema>): Promise<void> {
  const group = await hosted(who, id);
  // Anyone who had arrived for the old time has not arrived for this one.
  const changed = await PracticeGroup.updateOne({ _id: id, ...coming(new Date()) }, { $set: change, $unset: { 'members.$[].hereAt': 1 } });
  if (changed.matchedCount === 0) throw ApiError.conflict('It is too late to change this one.');
  await tell(group, who.id, `Changed: your ${nameOf(group).toLowerCase()} is ${formatDateTime(change.startsAt)}`, change.place, 'slot_rescheduled');
}

export async function cancelGroup(who: Who, id: string): Promise<void> {
  const group = await hosted(who, id);
  const called = await PracticeGroup.updateOne({ _id: id, startedAt: { $exists: false }, cancelledAt: { $exists: false } }, { $set: { cancelledAt: new Date() } });
  if (called.modifiedCount === 0) throw ApiError.conflict('It has already begun, or been called off.');
  await tell(group, who.id, `Called off: ${nameOf(group).toLowerCase()}, ${formatDateTime(group.startsAt)}`, '', 'slot_cancelled');
}

/** Says they have arrived. Possible until the thinking is over: after that they have missed too much to be marked. */
export async function arrive(who: Who, id: string, now = new Date()): Promise<void> {
  const group = await mine(who, id);
  if (!isIn(group, who.id)) throw ApiError.forbidden('Join it first.');
  const status = statusOf(group, now);
  const inTime = status === 'open' ? now.getTime() >= group.startsAt.getTime() - EARLY_MS : phaseAt(group, now)?.phase.id === 'prepare';
  if (!inTime) throw ApiError.conflict(status === 'open' ? `You can say you are here from ${formatDateTime(new Date(group.startsAt.getTime() - EARLY_MS))}.` : 'They have begun without you. Catch the next one.');
  await PracticeGroup.updateOne({ _id: id, members: { $elemMatch: { user: who.id, hereAt: { $exists: false } } } }, { $set: { 'members.$.hereAt': now } });
}

export async function startGroup(who: Who, id: string, now = new Date()): Promise<void> {
  const group = await hosted(who, id);
  if (statusOf(group, now) !== 'open') throw ApiError.conflict('It cannot be started now.');
  if (now.getTime() < group.startsAt.getTime() - EARLY_MS) throw ApiError.conflict('It is too early to start.');
  const { quorum, led } = KIND_META[group.kind];
  const here = new Set([who.id, ...group.members.filter((member) => member.hereAt).map((member) => String(member.user))]).size;
  if (here < quorum) throw ApiError.conflict(`You need ${quorum} of you here. ${here === 1 ? 'Only you have' : `${here} have`} said so.`);
  const topics = topicsFor(group.kind);
  const drawn = group.surprise ? topics[randomInt(topics.length)] : null;
  const started = await PracticeGroup.updateOne(
    { _id: id, startedAt: { $exists: false }, cancelledAt: { $exists: false } },
    // Whoever runs a case has nobody marking them, but still marks the rest.
    { $set: { startedAt: now, 'members.$[host].hereAt': now, ...(drawn ? { topicId: drawn.id, title: drawn.title } : {}) } },
    { arrayFilters: [{ 'host.user': group.host, 'host.hereAt': { $exists: false } }] }
  );
  if (started.modifiedCount === 0) throw ApiError.conflict('It has already begun.');
  await tell(group, who.id, `Your ${nameOf(group).toLowerCase()} has started`, led ? 'Open it to read the case.' : 'Open it to see the topic.');
}

export async function endGroup(who: Who, id: string, now = new Date()): Promise<void> {
  const group = await hosted(who, id);
  if (statusOf(group, now) !== 'running') throw ApiError.conflict('It is not running.');
  await PracticeGroup.updateOne({ _id: id, endedAt: { $exists: false } }, { $set: { endedAt: now } });
}

export const ratingsSchema = z.object({
  ratings: z.array(z.object({ to: z.string().regex(/^[0-9a-f]{24}$/i), scores: z.record(z.string().max(20), z.number().int().min(1).max(5)), note: z.string().trim().max(500).default('') })).min(1).max(12),
});

/**
 * Marks for everyone at once, so nobody can be left out quietly. Returns anyone
 * who was there with nobody to mark, for whom this finishes it.
 */
export async function rate(who: Who, id: string, { ratings }: z.infer<typeof ratingsSchema>, now = new Date()): Promise<string[]> {
  const group = await mine(who, id);
  const own = group.members.find((member) => String(member.user) === who.id);
  if (!own?.hereAt) throw ApiError.forbidden('Only people who were there can do this.');
  if (own.ratedAt) throw ApiError.conflict('You have already done this.');
  if (statusOf(group, now) !== 'rating') throw ApiError.conflict(statusOf(group, now) === 'running' ? 'Finish first. Then say how it went.' : 'The time for this has passed.');
  const expected = markedBy(group, who.id);
  const keys = KIND_META[group.kind].rubric.map(({ key }) => key);
  const complete = ratings.length === expected.length && expected.every((user) => {
    const given = ratings.find((rating) => rating.to === user);
    return given && Object.keys(given.scores).length === keys.length && keys.every((key) => given.scores[key]);
  });
  if (!complete) throw ApiError.unprocessable('Score everyone who was there, on every line.');
  // First, so that two clicks cannot both get through.
  const claimed = await PracticeGroup.updateOne({ _id: id, members: { $elemMatch: { user: who.id, ratedAt: { $exists: false } } } }, { $set: { 'members.$.ratedAt': now } });
  if (claimed.modifiedCount === 0) throw ApiError.conflict('You have already done this.');
  await PracticeRating.insertMany(ratings.map((rating) => ({ ...rating, group: id, campus: who.campus, kind: group.kind, from: who.id })));
  const after = await mine(who, id);
  if (statusOf(after, now) === 'finished') await tell({ _id: group._id, members: after.members.filter((member) => member.hereAt) }, who.id, `Your feedback is in: ${group.title}`, 'Everyone has marked everyone. See what they said.');
  return after.members.filter((member) => member.hereAt && markedBy(after, String(member.user)).length === 0).map((member) => String(member.user));
}

const average = (values: number[]) => (values.length ? Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 10) / 10 : null);
const scoreOf = (rating: IPracticeRating, key: string): number => (rating.scores as Record<string, number>)[key] ?? 0;

/** What the others said, without saying who. Null until it is time: seeing marks arrive one by one would give away whose they are. */
async function feedbackFor(who: Who, group: IPracticeGroup, now: Date) {
  const own = group.members.find((member) => String(member.user) === who.id);
  if (!own?.hereAt || statusOf(group, now) !== 'finished') return null;
  // Marking the others is the price of reading yours.
  if (!own.ratedAt && markedBy(group, who.id).length > 0) return { locked: true as const };
  const ratings = await PracticeRating.find({ group: group._id, to: who.id }).sort({ _id: 1 }).lean<IPracticeRating[]>();
  return {
    locked: false as const, from: ratings.length,
    scores: KIND_META[group.kind].rubric.map(({ key, label }) => ({ key, label, average: average(ratings.map((rating) => scoreOf(rating, key))) })),
    // In an order that has nothing to do with who was first.
    notes: ratings.filter((rating) => rating.note && !rating.hiddenAt).map((rating) => ({ _id: String(rating._id), text: rating.note })).sort((a, b) => a.text.localeCompare(b.text)),
  };
}

async function peopleOf(campus: string, ids: readonly unknown[]) {
  const people = await User.find({ _id: { $in: ids as string[] }, ...membersOf(campus) }).select('name image').lean();
  return new Map(people.map((person) => [String(person._id), { name: person.name, image: person.image ?? '' }]));
}
const GONE = { name: 'Someone who has left', image: '' };

const summary = (who: Who, group: IPracticeGroup, people: Map<string, { name: string; image: string }>, now: Date) => {
  const status = statusOf(group, now);
  const known = !group.surprise || Boolean(group.startedAt);
  return {
    _id: String(group._id), kind: group.kind, status, startsAt: group.startsAt, minutes: group.minutes, seats: group.seats, taken: group.members.length,
    title: known ? group.title : '', surprise: !known, host: { _id: String(group.host), ...(people.get(String(group.host)) ?? GONE) },
    joined: isIn(group, who.id), hosting: isHost(group, who.id),
  };
};
export type PracticeSummary = ReturnType<typeof summary>;

/** How many someone has coming up, and how many more they could join. */
export async function comingPractices(who: Pick<Who, 'id' | 'campus'>, now = new Date()): Promise<{ joined: number; open: number }> {
  const here = { campus: who.campus, ...coming(now) };
  const [joined, open] = await Promise.all([
    PracticeGroup.countDocuments({ ...here, 'members.user': who.id }),
    PracticeGroup.countDocuments({ ...here, 'members.user': { $ne: who.id }, $expr: { $lt: [{ $size: '$members' }, '$seats'] } }),
  ]);
  return { joined, open };
}

/** What anyone here can join, soonest first, and their own. */
export async function listGroups(who: Who, now = new Date()) {
  const [open, own] = await Promise.all([
    PracticeGroup.find({ campus: who.campus, ...coming(now), 'members.user': { $ne: who.id } }).sort({ startsAt: 1 }).limit(60).lean<IPracticeGroup[]>(),
    PracticeGroup.find({ campus: who.campus, 'members.user': who.id }).sort({ startsAt: -1 }).limit(40).lean<IPracticeGroup[]>(),
  ]);
  const people = await peopleOf(who.campus, [...open, ...own].map((group) => group.host));
  return {
    open: open.map((group) => summary(who, group, people, now)),
    mine: own.map((group) => summary(who, group, people, now)).filter(({ status }) => status !== 'missed' && status !== 'cancelled'),
    progress: await progressOf(who, now),
  };
}

/** How someone’s marks have moved, over everything they can already see. */
async function progressOf(who: Who, now: Date) {
  const done = (await PracticeGroup.find({ campus: who.campus, members: { $elemMatch: { user: who.id, hereAt: { $exists: true } } } }).sort({ startsAt: 1 }).limit(100).lean<IPracticeGroup[]>())
    .filter((group) => statusOf(group, now) === 'finished' && (group.members.find((member) => String(member.user) === who.id)?.ratedAt || markedBy(group, who.id).length === 0));
  const ratings = await PracticeRating.find({ to: who.id, group: { $in: done.map((group) => group._id) } }).lean<IPracticeRating[]>();
  return PRACTICE_KINDS.map((kind) => {
    const own = done.filter((group) => group.kind === kind);
    const each = (group: IPracticeGroup) => ratings.filter((rating) => String(rating.group) === String(group._id));
    return {
      kind, count: own.length,
      scores: KIND_META[kind].rubric.map(({ key, label }) => {
        const of = (groups: IPracticeGroup[]) => average(groups.flatMap(each).map((rating) => scoreOf(rating, key)));
        return { key, label, latest: of(own.slice(-1)), before: of(own.slice(0, -1)) };
      }),
    };
  }).filter(({ count }) => count > 0);
}
export type PracticeList = Awaited<ReturnType<typeof listGroups>>;

export async function groupPage(who: Who, id: string, now = new Date()) {
  const group = await mine(who, id);
  const people = await peopleOf(who.campus, group.members.map((member) => member.user));
  const status = statusOf(group, now);
  const inIt = isIn(group, who.id);
  const topic = TOPIC_BY_ID.get(group.topicId);
  const meta = KIND_META[group.kind];
  const over = status === 'rating' || status === 'finished';
  const phase = phaseAt(group, now);
  const end = endOf(group);
  return {
    ...summary(who, group, people, now),
    now, phase: phase && { ...phase.phase, endsAt: phase.endsAt },
    // Where it is, and the case itself, are for the people in it.
    place: inIt ? group.place : null,
    prompt: inIt && group.startedAt ? (topic?.prompt ?? null) : null,
    notes: inIt && group.startedAt && topic?.notes && (isHost(group, who.id) || over) ? topic.notes : null,
    canArrive: inIt && !group.members.some((member) => String(member.user) === who.id && member.hereAt) && (status === 'open' ? now.getTime() >= group.startsAt.getTime() - EARLY_MS : phase?.phase.id === 'prepare'),
    canStart: status === 'open' && isHost(group, who.id) && now.getTime() >= group.startsAt.getTime() - EARLY_MS,
    quorum: meta.quorum,
    members: group.members.map((member) => ({ _id: String(member.user), ...(people.get(String(member.user)) ?? GONE), here: Boolean(member.hereAt), host: isHost(group, String(member.user)) })),
    // How many, not who: who finished when would help someone guess whose note is whose.
    marked: { done: group.members.filter((member) => member.ratedAt).length, of: group.members.filter((member) => member.hereAt && markedBy(group, String(member.user)).length > 0).length },
    toRate: status === 'rating' && group.members.some((member) => String(member.user) === who.id && member.hereAt && !member.ratedAt) ? markedBy(group, who.id) : [],
    closesAt: end && status === 'rating' ? new Date(end.getTime() + RATING_MS) : null,
    feedback: await feedbackFor(who, group, now),
  };
}
export type PracticePage = Awaited<ReturnType<typeof groupPage>>;
