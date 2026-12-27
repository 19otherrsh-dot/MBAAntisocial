import { Types } from 'mongoose';
import type { Actor } from '@campus/core/api/handler';
import { ROLE_TRACK_META, type RoleTrack } from '@campus/core/constants';
import { institutes } from '@campus/core/institutes/directory';
import type { Chore } from '@campus/core/jobs/chores';
import { membersOf, membershipAt } from '@campus/core/membership/access';
import Application from '@campus/core/models/Application';
import Cv from '@campus/core/models/Cv';
import ReadinessSnapshot from '@campus/core/models/ReadinessSnapshot';
import User from '@campus/core/models/User';
import { dayKey } from '@campus/core/time';
import { protect, type Counted, type SafeGroup, type Shown } from './protect';
import { READINESS_STEPS, READY_AT } from './steps';
import { inParallel } from '@campus/core/batches';
import { enqueue, type JobHandler } from '@campus/core/jobs/queue';

/** Everyone here to be placed. Seniors who host are `mentor`s, and are placed too. */
const PLACED = { role: { $in: ['student', 'mentor'] as const }, active: true };
export const READY = 'ready';

export interface ReadinessReport {
  all: SafeGroup;
  byYear: SafeGroup[];
  byTrack: SafeGroup[];
}

/** The kind of role each person is going for: what most of their applications are for, or failing that, a CV version. */
async function aimsOf(campus: string): Promise<Map<string, RoleTrack>> {
  const [applied, versions] = await Promise.all([
    Application.aggregate<{ _id: { user: unknown; track: RoleTrack }; n: number }>([{ $match: { campus } }, { $group: { _id: { user: '$user', track: '$track' }, n: { $sum: 1 } } }, { $sort: { n: 1, '_id.track': 1 } }]),
    Cv.find({ campus, 'versions.track': { $ne: null } }).select('user versions.track').lean(),
  ]);
  const aims = new Map<string, RoleTrack>();
  for (const { user, versions: own } of versions) { const track = own.find((version) => version.track)?.track; if (track) aims.set(String(user), track); }
  // Sorted fewest first, so the last word goes to the track they applied to most.
  for (const { _id } of applied) aims.set(String(_id.user), _id.track);
  return aims;
}

export async function buildReadiness(campus: string): Promise<ReadinessReport | null> {
  const [members, aims, ...done] = await Promise.all([
    User.find(membersOf(campus, PLACED)).select('campus batch portal course department years year senior role memberships').lean(), aimsOf(campus),
    ...READINESS_STEPS.map((step) => step.done(campus).then((people) => new Set(people.map(String)))),
  ]);
  const people = members.map((member) => {
    const id = String(member._id);
    const steps = READINESS_STEPS.map((_, i) => done[i].has(id));
    return { senior: membershipAt(member, campus)?.senior ?? false, track: aims.get(id) ?? null, steps, ready: steps.filter(Boolean).length >= READY_AT };
  });
  const count = (key: string, label: string, group: typeof people): Counted => ({
    key, label, people: group.length,
    done: { ...Object.fromEntries(READINESS_STEPS.map((step, i) => [step.id, group.filter((person) => person.steps[i]).length])), [READY]: group.filter((person) => person.ready).length },
  });
  const years = protect([count('1', 'Juniors', people.filter(({ senior }) => !senior)), count('2', 'Seniors', people.filter(({ senior }) => senior))]);
  if (!years) return null;
  const tracks = [...new Set(people.map(({ track }) => track))];
  const byTrack = protect(tracks.map((track) => count(track ?? 'none', track ? ROLE_TRACK_META[track].label : 'Not chosen yet', people.filter((person) => person.track === track))));
  return { all: years.all, byYear: years.groups, byTrack: byTrack?.groups ?? [] };
}

/** Today's figures, worked out the first time they are wanted and the same for the rest of the day. */
async function today(campus: string, now: Date): Promise<ReadinessReport | null> {
  const key = { campus, day: dayKey(now) };
  const known = await ReadinessSnapshot.findOne(key).lean();
  if (known) return known.report as ReadinessReport;
  const report = await buildReadiness(campus);
  if (!report) return null;
  const saved = await ReadinessSnapshot.findOneAndUpdate(key, { $setOnInsert: { ...key, report } }, { upsert: true, returnDocument: 'after' }).lean();
  return (saved?.report as ReadinessReport) ?? report;
}

export interface TrendPoint {
  day: string;
  value: Shown;
}
export async function readinessFor(campus: string, now = new Date()) {
  const report = await today(campus, now);
  const past = await ReadinessSnapshot.find({ campus }).sort({ day: -1 }).limit(370).select('day report.all').lean();
  const trend: TrendPoint[] = [];
  // One a week is enough to see a direction.
  for (const { day, report: old } of past) {
    if (trend.length === 0 || (Date.parse(trend.at(-1)!.day) - Date.parse(day)) / 86_400_000 >= 7) trend.push({ day, value: (old as ReadinessReport).all.shares[READY] });
  }
  return { steps: [...READINESS_STEPS.map(({ id, staffLabel }) => ({ id, label: staffLabel })), { id: READY, label: `Has done ${READY_AT} of these` }], report, trend: trend.slice(0, 26).reverse() };
}
export type Readiness = Awaited<ReturnType<typeof readinessFor>>;

/** Keeps a figure for every day, whether or not anyone looked. */
export const DAILY_READINESS: Chore = {
  name: 'daily_readiness',
  // Looking at everyone in a college takes a while, so each is a job of its own.
  async run() {
    const day = dayKey(new Date());
    const open = (await institutes.list()).filter((institute) => institute.id && institute.status === 'active' && institute.apps.student);
    await inParallel(open, 10, ({ key }) => enqueue({ type: READINESS_JOB, campus: key, payload: { campus: key }, dedupeKey: `readiness:${day}:${key}` }));
  },
};

const READINESS_JOB = 'readiness.daily';
export const readinessHandler: JobHandler<{ campus: string }> = {
  type: READINESS_JOB,
  async run({ campus }) {
    await today(campus, new Date());
    return { done: true };
  },
};

/** One student's own list. Theirs alone. */
export async function ownReadiness(actor: Pick<Actor, 'id' | 'campus' | 'role'>) {
  if (!(PLACED.role.$in as readonly string[]).includes(actor.role)) return null;
  const me = new Types.ObjectId(actor.id);
  const done = await Promise.all(READINESS_STEPS.map((step) => step.done(actor.campus, me)));
  return READINESS_STEPS.map(({ id, label, href }, i) => ({ id, label, href, done: done[i].length > 0 }));
}
