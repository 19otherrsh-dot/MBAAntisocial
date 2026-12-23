import { ApiError } from '../api/errors';
import { env } from '../env';
import { track } from '../analytics/track';
import type { AiFeature } from '../models/AiUsage';
import { instituteFor } from '../institutes/directory';
import { instituteLimits } from '../plans/usage';
import { campusMonthly, limitOf, personDaily, type AiCaller, type AiQuota } from './quotas';
import { MongoQuotaStore, MongoUsageLog, type QuotaStore, type TokenCount, type UsageLog } from './store';

export interface QuotaStatus {
  name: AiQuota['name'];
  used: number;
  limit: number;
  left: number;
  resetsAt: Date;
}

/**
 * Runs AI work inside the caller's allowances.
 *
 * Units are taken before the model is called, so a burst of parallel requests
 * cannot slip past the limit, and handed back if the call fails — nobody pays
 * for an answer they did not get.
 */
export class AiMeter {
  constructor(
    private readonly quotas: readonly AiQuota[],
    private readonly store: QuotaStore,
    private readonly log: UsageLog,
    private readonly onRefused: (caller: AiCaller, quota: AiQuota) => void = () => {}
  ) {}

  async run<T>(
    caller: AiCaller,
    feature: AiFeature,
    work: (reportTokens: (count: TokenCount) => Promise<void>) => Promise<T>,
    now: Date = new Date()
  ): Promise<T> {
    const taken: string[] = [];
    const giveBack = () => Promise.all(taken.map((key) => this.store.give(key)));

    for (const quota of this.quotas) {
      const { key, resetsAt } = quota.window(caller, now);
      if (await this.store.take(key, await limitOf(quota, caller), resetsAt)) {
        taken.push(key);
        continue;
      }
      await giveBack();
      this.onRefused(caller, quota);
      throw new ApiError(429, 'ai_limit_reached', quota.message, { limit: quota.name, resetsAt });
    }

    let result: T;
    try {
      result = await work((count) => this.quietly(() => this.log.tokens(caller, feature, now, count)));
    } catch (error) {
      await giveBack();
      throw error;
    }
    await this.quietly(() => this.log.call(caller, feature, now));
    return result;
  }

  async status(caller: AiCaller, now: Date = new Date()): Promise<QuotaStatus[]> {
    return Promise.all(
      this.quotas.map(async (quota) => {
        const { key, resetsAt } = quota.window(caller, now);
        const [used, limit] = await Promise.all([this.store.used(key), limitOf(quota, caller)]);
        return { name: quota.name, used, limit, left: Math.max(0, limit - used), resetsAt };
      })
    );
  }

  /** Reporting must not turn an answered question into an error. */
  private async quietly(write: () => Promise<void>): Promise<void> {
    try {
      await write();
    } catch (error) {
      console.error('[ai-usage] could not record usage:', error);
    }
  }
}

export const aiMeter = new AiMeter(
  [
    personDaily(env.AI_DAILY_LIMIT_PER_PERSON),
    campusMonthly(env.AI_MONTHLY_LIMIT_PER_CAMPUS, async (caller) => instituteLimits(await instituteFor(caller.campus)).ai),
  ],
  new MongoQuotaStore(),
  new MongoUsageLog(),
  (caller, quota) => void track(caller.id, { name: 'ai_limit_reached', props: { limit: quota.name } })
);
