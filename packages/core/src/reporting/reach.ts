import AlumniProfile from '../models/AlumniProfile';
import AlumniRecord from '../models/AlumniRecord';
import { MailSuppression } from '../models/Campaign';
import { APP_TIME_ZONE } from '../time';
import type { Span } from './span';
import { within } from './span';

/** How far the college's list has got: who is on it, who can be written to, and who has joined. */
export interface Reach {
  listed: number;
  /** Has an address nobody has said is wrong and no email has bounced from. */
  reachable: number;
  invited: number;
  joined: number;
  /** Of those who can be written to. */
  reachableJoined: number;
}
const COUNTS = ['listed', 'reachable', 'invited', 'joined', 'reachableJoined'] as const;
const NONE: Reach = { listed: 0, reachable: 0, invited: 0, joined: 0, reachableJoined: 0 };
const add = (a: Reach, b: Reach): Reach => Object.fromEntries(COUNTS.map((key) => [key, a[key] + b[key]])) as unknown as Reach;

const has = (field: string) => ({ $gt: [`$${field}`, null] });
const count = (...all: object[]) => ({ $sum: { $cond: [{ $and: all }, 1, 0] } });

/** Records whose address looks fine and is not: mail to it came back, or whoever has it said so. */
async function deadAddresses(campus: string): Promise<Array<{ gradYear: number; claimedBy?: unknown }>> {
  const dead = await MailSuppression.find({ campus: { $in: ['*', campus] }, reason: { $in: ['bounced', 'not_theirs'] } }).select('email').lean();
  if (dead.length === 0) return [];
  return AlumniRecord.find({ campus, email: { $in: dead.map((entry) => entry.email) }, disputedAt: { $exists: false } }).select('gradYear claimedBy').lean();
}

/** One line for each graduating year. */
async function reachByYear(campus: string): Promise<Map<number, Reach>> {
  const good = [{ $gt: ['$email', ''] }, { $not: has('disputedAt') }];
  const [rows, dead] = await Promise.all([
    AlumniRecord.aggregate<Reach & { _id: number }>([
      { $match: { campus } },
      { $group: { _id: '$gradYear', listed: { $sum: 1 }, reachable: count(...good), invited: count(has('invitedAt')), joined: count(has('claimedBy')), reachableJoined: count(...good, has('claimedBy')) } },
    ]),
    deadAddresses(campus),
  ]);
  const years = new Map(rows.map(({ _id, ...reach }) => [_id, reach]));
  for (const { gradYear, claimedBy } of dead) {
    const year = years.get(gradYear);
    if (!year) continue;
    year.reachable -= 1;
    if (claimedBy) year.reachableJoined -= 1;
  }
  return years;
}

export async function reachFigures(campus: string) {
  const years = await reachByYear(campus);
  const total = [...years.values()].reduce(add, NONE);
  // Five years at a time: enough to see which batches to chase, and few enough to read.
  const groups = new Map<number, Reach>();
  for (const [year, reach] of years) {
    const start = Math.floor(year / 5) * 5;
    groups.set(start, add(groups.get(start) ?? NONE, reach));
  }
  const batches = [...groups].sort(([a], [b]) => b - a).map(([from, reach]) => ({ from, to: from + 4, ...reach }));
  return { total, batches };
}

/** Members who joined in each of the last twelve months, oldest first, with the empty months in. */
export async function joinedByMonth(campus: string, now: Date): Promise<Array<{ month: string; count: number }>> {
  const [year, month] = new Intl.DateTimeFormat('en-CA', { timeZone: APP_TIME_ZONE, year: 'numeric', month: '2-digit' }).format(now).split('-').map(Number);
  const months = Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(year, month - 12 + i, 1)).toISOString().slice(0, 7));
  const rows = await AlumniProfile.aggregate<{ _id: string; count: number }>([
    { $match: { campus, createdAt: { $gte: new Date(Date.UTC(year, month - 12, 1) - 86_400_000) } } },
    { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$createdAt', timezone: APP_TIME_ZONE } }, count: { $sum: 1 } } },
  ]);
  const found = new Map(rows.map((row) => [row._id, row.count]));
  return months.map((name) => ({ month: name, count: found.get(name) ?? 0 }));
}

export const joinedWithin = (campus: string, span: Span) => AlumniProfile.countDocuments({ campus, createdAt: within(span) });
