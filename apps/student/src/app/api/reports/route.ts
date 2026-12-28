import { z } from 'zod';
import { created, ok, paginationSchema, route } from '@campus/core/api/handler';
import { createReportSchema, resolveReportSchema } from '@/lib/validation';
import { decide, putBack } from '@/lib/moderation/decide';
import { fileReport } from '@/lib/moderation/file';
import { decidedCases, openCases } from '@/lib/moderation/queue';

/**
 * Reporting and the moderator queue (§11).
 *
 * This exists in the first release rather than alongside a later anonymity
 * feature, because "add moderation tooling before shipping anonymity" only
 * works if the tooling is already there when the pressure to ship arrives.
 */

/** Files a report. Any signed-in user, one report per target. */
export const POST = route({ body: createReportSchema, rateLimit: 'report' }, async ({ actor, body }) => {
  const report = await fileReport(actor, body);
  return report ? created({ report }) : ok({ report: null, alreadyReported: true });
});

/** What is waiting for a moderator, or what they have decided. */
export const GET = route({ requireModerator: true, query: paginationSchema.extend({ show: z.enum(['open', 'decided']).default('open') }) }, async ({ actor, query }) =>
  ok(query.show === 'decided' ? await decidedCases(actor.campus, query) : await openCases(actor.campus, query))
);

/** Settles what is reported, or puts back what was hidden. */
export const PATCH = route({ body: resolveReportSchema, requireModerator: true, rateLimit: 'write' }, async ({ actor, body: { reportId, resolution, note, message } }) =>
  ok({ report: resolution === 'put_back' ? await putBack(actor, reportId, note) : await decide(actor, reportId, resolution, note, message) })
);
