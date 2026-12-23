import AiQuotaCounter from '../models/AiQuotaCounter';
import AiUsage, { type AiFeature } from '../models/AiUsage';
import { monthKey, type AiCaller } from './quotas';

/** Counts against a limit. The meter depends on this, not on MongoDB. */
export interface QuotaStore {
  /** Takes one unit; false when none are left. Must be safe under concurrency. */
  take(key: string, limit: number, expiresAt: Date): Promise<boolean>;
  give(key: string): Promise<void>;
  used(key: string): Promise<number>;
}

export interface TokenCount {
  inputTokens?: number;
  outputTokens?: number;
}

/** Records what was used, for reporting. Separate from enforcing the limit. */
export interface UsageLog {
  call(caller: AiCaller, feature: AiFeature, now: Date): Promise<void>;
  tokens(caller: AiCaller, feature: AiFeature, now: Date, count: TokenCount): Promise<void>;
}

const isDuplicateKey = (error: unknown) => (error as { code?: number } | null)?.code === 11000;

export class MongoQuotaStore implements QuotaStore {
  async take(key: string, limit: number, expiresAt: Date): Promise<boolean> {
    if (limit <= 0) return false;
    /*
     * One conditional update: it matches only while there is room. At the
     * limit it matches nothing, so the upsert tries to insert a second row for
     * the same key and the unique index refuses it. Two first-ever requests
     * can also collide that way with room to spare, hence one retry.
     */
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        await AiQuotaCounter.updateOne(
          { key, used: { $lt: limit } },
          { $inc: { used: 1 }, $setOnInsert: { expiresAt } },
          { upsert: true }
        );
        return true;
      } catch (error) {
        if (!isDuplicateKey(error)) throw error;
      }
    }
    return false;
  }

  async give(key: string): Promise<void> {
    await AiQuotaCounter.updateOne({ key, used: { $gt: 0 } }, { $inc: { used: -1 } });
  }

  async used(key: string): Promise<number> {
    return (await AiQuotaCounter.findOne({ key }).select('used').lean())?.used ?? 0;
  }
}

export class MongoUsageLog implements UsageLog {
  private add(caller: AiCaller, feature: AiFeature, now: Date, inc: Record<string, number>) {
    return AiUsage.updateOne(
      { user: caller.id, month: monthKey(now), feature },
      { $inc: inc, $setOnInsert: { campus: caller.campus } },
      { upsert: true }
    );
  }
  async call(caller: AiCaller, feature: AiFeature, now: Date): Promise<void> {
    await this.add(caller, feature, now, { calls: 1 });
  }
  async tokens(caller: AiCaller, feature: AiFeature, now: Date, count: TokenCount): Promise<void> {
    await this.add(caller, feature, now, {
      inputTokens: count.inputTokens ?? 0,
      outputTokens: count.outputTokens ?? 0,
    });
  }
}
