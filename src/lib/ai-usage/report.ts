import AiUsage, { AI_FEATURES, type AiFeature } from '@/models/AiUsage';
import { zonedParts } from '@/lib/time';
import { aiMeter } from './meter';
import { monthKey } from './quotas';

const MONTHS = 6;

export interface AiUsageReport {
  month: string;
  used: number;
  limit: number;
  resetsAt: string;
  people: number;
  inputTokens: number;
  outputTokens: number;
  features: Array<{ feature: AiFeature; calls: number; people: number }>;
  months: Array<{ month: string; calls: number }>;
}

/** The last `count` month keys, oldest first. */
export function recentMonths(count: number, now: Date = new Date()): string[] {
  const { year, month } = zonedParts(now);
  return Array.from({ length: count }, (_, index) => {
    const back = new Date(Date.UTC(year, month - 1 - (count - 1 - index), 1));
    return back.toISOString().slice(0, 7);
  });
}

/** What a campus spent on AI this month. Totals only; no row names a person. */
export async function campusAiUsage(actor: { id: string; campus: string }, now: Date = new Date()): Promise<AiUsageReport> {
  const month = monthKey(now);
  const months = recentMonths(MONTHS, now);

  const [status, features, totals] = await Promise.all([
    aiMeter.status(actor, now),
    AiUsage.aggregate<{ _id: AiFeature; calls: number; people: number; inputTokens: number; outputTokens: number }>([
      { $match: { campus: actor.campus, month, calls: { $gt: 0 } } },
      {
        $group: {
          _id: '$feature',
          calls: { $sum: '$calls' },
          // One row per person per feature per month, so rows are people.
          people: { $sum: 1 },
          inputTokens: { $sum: '$inputTokens' },
          outputTokens: { $sum: '$outputTokens' },
        },
      },
    ]),
    AiUsage.aggregate<{ _id: string; calls: number }>([
      { $match: { campus: actor.campus, month: { $in: months } } },
      { $group: { _id: '$month', calls: { $sum: '$calls' } } },
    ]),
  ]);

  const people = await AiUsage.distinct('user', { campus: actor.campus, month, calls: { $gt: 0 } });
  const campus = status.find((quota) => quota.name === 'campus')!;
  const byFeature = new Map(features.map((row) => [row._id, row]));
  const byMonth = new Map(totals.map((row) => [row._id, row.calls]));

  return {
    month,
    used: campus.used,
    limit: campus.limit,
    resetsAt: campus.resetsAt.toISOString(),
    people: people.length,
    inputTokens: features.reduce((sum, row) => sum + row.inputTokens, 0),
    outputTokens: features.reduce((sum, row) => sum + row.outputTokens, 0),
    features: AI_FEATURES.map((feature) => ({
      feature,
      calls: byFeature.get(feature)?.calls ?? 0,
      people: byFeature.get(feature)?.people ?? 0,
    })),
    months: months.map((key) => ({ month: key, calls: byMonth.get(key) ?? 0 })),
  };
}
