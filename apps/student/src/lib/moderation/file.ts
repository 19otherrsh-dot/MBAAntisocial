import { Types } from 'mongoose';
import type { z } from 'zod';
import type { Actor } from '@campus/core/api/handler';
import { ApiError } from '@campus/core/api/errors';
import Report from '@campus/core/models/Report';
import type { createReportSchema } from '@/lib/validation';
import { REPORT_TARGETS } from './targets';

/** How many different people have to report a post or a reply before it is put aside. */
export const ENOUGH_TO_HOLD = 3;

/** Files a report with the moderators who can deal with it. Null when this person has reported the same thing before. */
export async function fileReport(actor: Actor, body: z.infer<typeof createReportSchema>) {
  const kind = REPORT_TARGETS[body.targetType];
  // A post from another college is for the moderators there.
  const campus = kind.homeOf ? await kind.homeOf(actor, body.target ?? '', body.parent) : actor.campus;
  if (!campus) throw ApiError.notFound('That is not there any more.');
  const report = await Report.create({
    reporter: actor.id, campus, targetType: body.targetType, target: body.target ?? new Types.ObjectId(),
    excerpt: body.targetType === 'ai' ? body.excerpt : undefined, parent: body.parent, reason: body.reason, detail: body.detail,
  }).catch((error: unknown) => {
    // The unique (reporter, target) index makes a repeat filing a no-op rather
    // than a way to inflate the queue against someone.
    if ((error as { code?: unknown } | null)?.code === 11000) return null;
    throw error;
  });
  if (!report) return null;

  /*
   * Several people are enough to put something aside, but not to take it down:
   * that is for a moderator, and once one has let it stand it stays.
   */
  if (kind.hold) {
    const [reporters, settled] = await Promise.all([
      Report.countDocuments({ target: report.target, status: 'open' }),
      Report.exists({ target: report.target, status: { $ne: 'open' } }),
    ]);
    if (reporters >= ENOUGH_TO_HOLD && !settled) await kind.hold(report, true);
  }
  return { _id: String(report._id), status: report.status };
}
