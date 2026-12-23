import { monthKey } from '../ai-usage/quotas';
import { MentorMonth } from '../models/MentorOffer';
import { zonedParts, zonedTime } from '../time';

/** As the college sees it. */
export const monthStart = (now = new Date()): Date => {
  const { year, month } = zonedParts(now);
  return zonedTime({ year, month, day: 1 });
};
export const nextMonthStart = (now = new Date()): Date => {
  const { year, month } = zonedParts(now);
  return zonedTime({ year, month: month + 1, day: 1 });
};

/**
 * Counts a new request against what a mentor said they could take this month,
 * or refuses it. The month it was counted in, to give back later; null when
 * they are full.
 *
 * One conditional update, so however many students press at once, no more get
 * through than there are places. When the counter exists but is full, the
 * update matches nothing and the insert it tries instead hits the unique index.
 */
export async function takeRequest(mentor: string, campus: string, limit: number, now = new Date()): Promise<string | null> {
  const month = monthKey(now);
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      await MentorMonth.updateOne({ mentor, campus, month, used: { $lt: limit } }, { $inc: { used: 1 } }, { upsert: true });
      return month;
    } catch (error) {
      // Once can also be two first requests racing to make the counter.
      if ((error as { code?: number }).code !== 11000) throw error;
    }
  }
  return null;
}

/** For a request the student took back. One the mentor turned down still used up their time. */
export async function giveBackRequest(mentor: string, campus: string, month: string): Promise<void> {
  await MentorMonth.updateOne({ mentor, campus, month, used: { $gt: 0 } }, { $inc: { used: -1 } });
}

export async function requestsThisMonth(campus: string, mentors: readonly unknown[], now = new Date()): Promise<Map<string, number>> {
  const rows = await MentorMonth.find({ campus, mentor: { $in: mentors as string[] }, month: monthKey(now) }).lean();
  return new Map(rows.map((row) => [String(row.mentor), row.used]));
}
