import { z } from 'zod';
import { route, ok, created } from '@campus/core/api/handler';
import { objectId } from '@/lib/validation';
import { APPLICATION_STAGES, APPLICATION_STAGE_META } from '@campus/core/constants';
import { cancelVisit, createVisit, updateVisit, visitInputSchema } from '@/lib/season/manage';
import { audienceFor } from '@/lib/season/phase';
import { serialiseVisit } from '@/lib/season/visits';
import { startOfDay } from '@campus/core/time';
import Application from '@campus/core/models/Application';
import CompanyVisit from '@campus/core/models/CompanyVisit';

const OPEN_STAGES = APPLICATION_STAGES.filter((stage) => !APPLICATION_STAGE_META[stage].closed);

/** The whole calendar from today on, not just this week. */
export const GET = route({}, async ({ actor }) => {
  const [visits, tracked] = await Promise.all([
    CompanyVisit.find({
      campus: actor.campus,
      startsAt: { $gte: startOfDay() },
      ...(actor.canReadReport ? {} : { audience: { $in: audienceFor(actor.senior) } }),
    })
      .sort({ startsAt: 1 })
      .limit(300)
      .lean(),
    Application.distinct('companyKey', { user: actor.id, stage: { $in: OPEN_STAGES } }),
  ]);
  const tracking = new Set(tracked);
  return ok({ visits: visits.map((visit) => serialiseVisit(visit, tracking)) });
});

export const POST = route({ body: visitInputSchema, requireStaff: true, rateLimit: 'write' }, async ({ actor, body }) => {
  const visit = await createVisit(actor, body);
  return created({ visit: serialiseVisit(visit, new Set()) });
});

const patchSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('update'), visitId: objectId, visit: visitInputSchema }),
  z.object({ action: z.literal('cancel'), visitId: objectId }),
]);

export const PATCH = route({ body: patchSchema, requireStaff: true, rateLimit: 'write' }, async ({ actor, body }) => {
  const visit =
    body.action === 'update' ? await updateVisit(actor, body.visitId, body.visit) : await cancelVisit(actor, body.visitId);
  return ok({ visit: serialiseVisit(visit, new Set()) });
});
