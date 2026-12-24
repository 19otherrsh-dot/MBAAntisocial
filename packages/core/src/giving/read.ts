import type { Types } from 'mongoose';
import { ApiError } from '../api/errors';
import { MIN_REPORTABLE_COHORT } from '../constants';
import AlumniProfile from '../models/AlumniProfile';
import AlumniRecord from '../models/AlumniRecord';
import User from '../models/User';
import { Appeal, Gift, Pledge, type IAppeal, type IGift, type IPledge } from '../models/Giving';
import { accountOf } from '../payments/account';
import { invoicesFor } from '../payments/invoices';
import { recall } from './donor';
import { isApproved, taxYearOf } from './law';
import { profileFor } from './papers';

/** What donors see: the appeals, how each is going, and what they have given themselves. */
const WALL = 200;

export interface BatchRow {
  gradYear: number;
  /** Null under five: in a small batch, a number is a name. */
  givers: number | null;
  /** Of those from the batch the college knows of, in percent. */
  share: number | null;
  raised: number | null;
}

/** Batches side by side, by the share of each that has given. By share, so a small batch can win, and money is not what counts. Pure. */
export function rankBatches(gifts: ReadonlyArray<{ gradYear: number; givers: number; raised: number }>, sizes: ReadonlyMap<number, number>): BatchRow[] {
  return gifts
    .map(({ gradYear, givers, raised }) => {
      const enough = givers >= MIN_REPORTABLE_COHORT;
      // Someone who gives by cheque need not have joined, so a batch can have more givers than members.
      const size = Math.max(sizes.get(gradYear) ?? 0, givers);
      return { gradYear, givers: enough ? givers : null, share: enough ? Math.round((givers / size) * 100) : null, raised: enough ? raised : null };
    })
    .sort((a, b) => (b.share ?? -1) - (a.share ?? -1) || (b.givers ?? 0) - (a.givers ?? 0) || b.gradYear - a.gradYear);
}

export async function totalsOf(appeals: readonly Types.ObjectId[]): Promise<Map<string, { raised: number; givers: number }>> {
  const rows = await Gift.aggregate<{ _id: Types.ObjectId; raised: number; people: string[] }>([
    { $match: { appeal: { $in: [...appeals] }, status: 'given' } },
    { $group: { _id: { appeal: '$appeal', donor: '$donorKey' }, raised: { $sum: '$amount' } } },
    { $group: { _id: '$_id.appeal', raised: { $sum: '$raised' }, people: { $push: '$_id.donor' } } },
  ]);
  return new Map(rows.map(({ _id, raised, people }) => [String(_id), { raised, givers: people.length }]));
}

/** Whether it is taking gifts at this moment. */
export const isTaking = ({ state, endsAt }: Pick<IAppeal, 'state' | 'endsAt'>, now = new Date()): boolean => state === 'open' && (!endsAt || endsAt > now);
export const presentAppeal = (appeal: IAppeal, totals?: { raised: number; givers: number }) => ({
  id: String(appeal._id), title: appeal.title, about: appeal.about, goal: appeal.goal, suggested: appeal.suggested, giftType: appeal.giftType, endsAt: appeal.endsAt ?? null,
  contest: appeal.contest, wall: appeal.wall, foreign: appeal.foreign, state: appeal.state, taking: isTaking(appeal), raised: totals?.raised ?? 0, givers: totals?.givers ?? 0,
});
export type AppealView = ReturnType<typeof presentAppeal>;

/** Whether there is anything to give to at the moment. */
export const isRaising = async (campus: string, now = new Date()): Promise<boolean> =>
  Boolean(await Appeal.exists({ campus, state: 'open', $or: [{ endsAt: { $exists: false } }, { endsAt: { $gt: now } }] }));

export async function listAppeals(campus: string): Promise<AppealView[]> {
  const appeals = await Appeal.find({ campus, state: { $ne: 'draft' } }).sort({ state: -1, createdAt: -1 }).limit(100).lean<IAppeal[]>();
  const totals = await totalsOf(appeals.map(({ _id }) => _id));
  return appeals.map((appeal) => presentAppeal(appeal, totals.get(String(appeal._id)))).sort((a, b) => Number(b.taking) - Number(a.taking));
}

async function batchesFor(appeal: IAppeal): Promise<BatchRow[]> {
  const rows = await Gift.aggregate<{ _id: number; givers: number; raised: number }>([
    { $match: { appeal: appeal._id, status: 'given', gradYear: { $type: 'number' } } },
    { $group: { _id: { year: '$gradYear', donor: '$donorKey' }, raised: { $sum: '$amount' } } },
    { $group: { _id: '$_id.year', givers: { $sum: 1 }, raised: { $sum: '$raised' } } },
  ]);
  // As many as the college knows of: on its list, or here already, whichever is more.
  const count = [{ $match: { campus: appeal.campus, gradYear: { $in: rows.map(({ _id }) => _id) } } }, { $group: { _id: '$gradYear', n: { $sum: 1 } } }];
  const known = (await Promise.all([AlumniProfile.aggregate<{ _id: number; n: number }>(count), AlumniRecord.aggregate<{ _id: number; n: number }>(count)])).flat();
  const sizes = new Map<number, number>();
  for (const { _id, n } of known) sizes.set(_id, Math.max(sizes.get(_id) ?? 0, n));
  return rankBatches(rows.map(({ _id, givers, raised }) => ({ gradYear: _id, givers, raised })), sizes);
}

/** The people who said their name could be shown, newest first, each once. Never what they gave. */
async function wallFor(appeal: IAppeal) {
  const people = await Gift.aggregate<{ _id: string; name: string; user?: Types.ObjectId; gradYear?: number; last: Date }>([
    { $match: { appeal: appeal._id, status: 'given' } }, { $sort: { givenAt: 1 } },
    // Someone who has once asked not to be shown is not shown, whatever they said another time.
    { $group: { _id: '$donorKey', name: { $last: '$donor.name' }, user: { $last: '$user' }, gradYear: { $last: '$gradYear' }, last: { $last: '$givenAt' }, hidden: { $max: { $eq: ['$shown', 'hidden'] } } } },
    { $match: { hidden: false } }, { $sort: { last: -1 } }, { $limit: WALL },
  ]);
  // The name on their account. What someone types as their name for a receipt is between them and the college, and could say anything.
  const members = new Map((await User.find({ _id: { $in: people.flatMap(({ user }) => user ?? []) } }).select('name').lean()).map((user) => [String(user._id), user.name]));
  return people.map(({ name, user, gradYear }) => ({ name: user ? (members.get(String(user)) ?? name) : name, gradYear: gradYear ?? null }));
}

export async function readAppeal(viewer: { id: string; campus: string; gradYear: number | null }, id: string, asOffice = false) {
  const appeal = await Appeal.findOne({ _id: id, campus: viewer.campus }).lean<IAppeal>();
  if (!appeal || (appeal.state === 'draft' && !asOffice)) throw ApiError.notFound('There is no such appeal.');
  const [totals, batches, wall, profile, foreign, last, mine] = await Promise.all([
    totalsOf([appeal._id]), appeal.contest ? batchesFor(appeal) : [], appeal.wall ? wallFor(appeal) : [], profileFor(viewer.campus), accountOf(viewer.campus, 'foreign'),
    Gift.findOne({ campus: viewer.campus, user: viewer.id }).sort({ createdAt: -1 }).lean<IGift>(), Gift.exists({ appeal: appeal._id, user: viewer.id, status: 'given' }),
  ]);
  return {
    ...presentAppeal(appeal, totals.get(id)), batches, wall, mine: Boolean(mine), batch: viewer.gradYear,
    /** What the form can offer. */
    can: { foreign: appeal.foreign && Boolean(foreign) && Boolean(profile.fcra), auto: profile.auto, deduct: isApproved(profile.approval, profile.approvedUntil, new Date()) },
    donor: last ? recall(last.donor) : null, shown: last?.shown ?? null,
  };
}
export type AppealPage = Awaited<ReturnType<typeof readAppeal>>;

export async function myGiving(user: string, campus: string) {
  const [gifts, pledges] = await Promise.all([
    Gift.find({ campus, user, status: { $ne: 'waiting' } }).sort({ givenAt: -1 }).limit(300).lean<IGift[]>(),
    Pledge.find({ campus, user, status: { $ne: 'waiting' } }).sort({ createdAt: -1 }).limit(50).lean<IPledge[]>(),
  ]);
  const [appeals, invoices] = await Promise.all([
    Appeal.find({ _id: { $in: [...gifts, ...pledges].map(({ appeal }) => appeal) } }).select('title').lean<Pick<IAppeal, '_id' | 'title'>[]>(), invoicesFor(gifts.flatMap(({ payment }) => payment ?? [])),
  ]);
  const title = new Map(appeals.map((appeal) => [String(appeal._id), appeal.title]));
  const year = taxYearOf(new Date());
  return {
    gifts: gifts.map((gift) => ({
      id: String(gift._id), appeal: title.get(String(gift.appeal)) ?? '', amount: gift.amount, at: gift.givenAt ?? gift.createdAt, returned: gift.status === 'returned', shown: gift.shown, donor: recall(gift.donor),
      // Last year's can still be put right until the college files its statement.
      canAddTax: gift.status === 'given' && !gift.donor.idType && taxYearOf(gift.givenAt ?? gift.createdAt) >= year - 1,
      papers: invoices.filter((invoice) => String(invoice.payment) === String(gift.payment)).map(({ _id, number, kind }) => ({ id: String(_id), number, kind })),
    })),
    pledges: pledges.map((pledge) => ({
      id: String(pledge._id), appeal: title.get(String(pledge.appeal)) ?? '', amount: pledge.amount, every: pledge.every, times: pledge.times, given: pledge.given, nextOn: pledge.nextOn ?? null, status: pledge.status, auto: Boolean(pledge.mandate), startedOn: pledge.startsOn,
    })),
  };
}
export type MyGiving = Awaited<ReturnType<typeof myGiving>>;
