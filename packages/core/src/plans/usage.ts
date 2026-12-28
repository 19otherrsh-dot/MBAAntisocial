import AlumniRecord, { RECORDS_ORDER } from '../models/AlumniRecord';
import AiQuotaCounter from '../models/AiQuotaCounter';
import UsageCounter from '../models/UsageCounter';
import User from '../models/User';
import { monthKey } from '../ai-usage/quotas';
import { ApiError } from '../api/errors';
import { env } from '../env';
import { instituteFor, type Institute } from '../institutes/directory';
import { membersOf } from '../membership/access';
import { limitsFor, METRICS, type Limits, type Metric } from './registry';

/** Things counted here, as opposed to counted from records that already exist. */
type Counted = Extract<Metric, 'emails' | 'storageMb'>;
const periodOf = (metric: Counted, now: Date) => (metric === 'storageMb' ? 'all' : monthKey(now));

const counter = (metric: Counted) => async (campus: string, now: Date) =>
  (await UsageCounter.findOne({ campus, metric, period: periodOf(metric, now) }).lean())?.used ?? 0;

/** Where each figure comes from. */
const SOURCES: Record<Metric, (campus: string, now: Date) => Promise<number>> = {
  // Everyone, less the suspended few: both are numbers the index knows, where "not suspended" means reading each person.
  members: async (campus) => {
    const [all, suspended] = await Promise.all([User.countDocuments({ 'memberships.campus': campus }), User.countDocuments(membersOf(campus, { active: false }))]);
    return all - suspended;
  },
  records: (campus) => AlumniRecord.countDocuments({ campus }).hint(RECORDS_ORDER),
  ai: async (campus, now) => (await AiQuotaCounter.findOne({ key: `campus:${campus}:${monthKey(now)}` }).lean())?.used ?? 0,
  emails: counter('emails'),
  storageMb: async (campus, now) => Math.round((await counter('storageMb')(campus, now)) * 10) / 10,
};

export const instituteLimits = (institute: Pick<Institute, 'plan' | 'limits' | 'limited'>): Limits =>
  limitsFor(institute, { ai: env.AI_MONTHLY_LIMIT_PER_CAMPUS });

export interface UsageLine {
  metric: Metric;
  used: number;
  limit: number;
}

export async function usageOf(institute: Pick<Institute, 'key' | 'plan' | 'limits' | 'limited'>, now = new Date()): Promise<UsageLine[]> {
  const limits = instituteLimits(institute);
  return Promise.all(METRICS.map(async (metric) => ({ metric, used: await SOURCES[metric](institute.key, now), limit: limits[metric] })));
}

const isDuplicateKey = (error: unknown) => (error as { code?: number } | null)?.code === 11000;

/**
 * Takes some of an allowance, or refuses. One conditional update, so parallel
 * requests cannot go past the limit; see `MongoQuotaStore.take` for why the
 * duplicate-key case means "full" after one retry.
 */
export async function takeUsage(campus: string, metric: Counted, amount: number, now = new Date()): Promise<boolean> {
  const limit = instituteLimits(await instituteFor(campus))[metric];
  if (amount > limit) return false;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      await UsageCounter.updateOne(
        { campus, metric, period: periodOf(metric, now), used: { $lte: limit - amount } },
        { $inc: { used: amount } },
        { upsert: true }
      );
      return true;
    } catch (error) {
      if (!isDuplicateKey(error)) throw error;
    }
  }
  return false;
}

export async function giveBackUsage(campus: string, metric: Counted, amount: number, now = new Date()): Promise<void> {
  await UsageCounter.updateOne({ campus, metric, period: periodOf(metric, now), used: { $gte: amount } }, { $inc: { used: -amount } });
}

/**
 * Refuses a new member at a full college. A check rather than a reservation:
 * two people joining in the same instant may both get the last place, which
 * harms nobody.
 */
export async function assertRoomForMember(campus: string): Promise<void> {
  const institute = await instituteFor(campus);
  if (institute.limited) throw new ApiError(403, 'college_full', `${institute.name}’s plan has ended, so nobody new can join. Ask its admin to renew it.`);
  if ((await SOURCES.members(campus, new Date())) >= instituteLimits(institute).members) {
    throw new ApiError(403, 'college_full', `${institute.name} has reached its member limit. Ask its admin to contact us.`);
  }
}
