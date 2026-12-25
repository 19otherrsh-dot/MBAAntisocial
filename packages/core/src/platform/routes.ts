import { z } from 'zod';
import { created, ok, route } from '../api/handler';
import { inviteFields } from '../invitations/routes';
import { invite } from '../invitations/service';
import { jobOverview, retryJob } from '../jobs/queue';
import { brandCss } from '../branding/palette';
import { instituteFor } from '../institutes/directory';
import { instituteLimits, usageOf } from '../plans/usage';
import { METRIC_META, PLANS } from '../plans/registry';
import { brandCollege, collegeById, collegeKey, createCollege, listColleges, setCollegeStatus, setPilot, updateCollege } from './colleges';
import { pilotFields, pilotProgress } from '../reporting/pilot';
import { brandingFields, collegeFields } from './schemas';
import { feedIsOpen, setFeedOpen } from '../feed/reach';

const id = z.string().regex(/^[0-9a-f]{24}$/i, 'That does not look like a valid id.');
const reason = z.string().trim().max(500).default('');

/** Every college with what it uses, and the health of background work. */
export const getPlatform = route({ requireOperator: true }, async () =>
  ok({ feedOpen: await feedIsOpen(), colleges: await listColleges(), jobs: await jobOverview(), plans: PLANS, metrics: METRIC_META })
);

export const postCollege = route({ requireOperator: true, body: collegeFields, rateLimit: 'write' }, async ({ actor, body }) =>
  created(await createCollege(actor, body))
);

/** How a college’s trial is going. Counts only: running the platform is no reason to see a college’s people. */
export const getPilot = route({ requireOperator: true, query: z.object({ id }) }, async ({ query }) => {
  const institute = await collegeById(query.id);
  return ok({ pilot: institute.pilot, progress: institute.pilot && (await pilotProgress(institute.key, institute.pilot)) });
});

const change = z.discriminatedUnion('action', [
  z.object({ action: z.literal('update'), id, college: collegeFields }),
  z.object({ action: z.literal('pause'), id, reason: z.string().trim().min(1, 'Say why. The college’s admins will see it.').max(500) }),
  z.object({ action: z.literal('resume'), id, reason }),
  z.object({ action: z.literal('invite'), id, ...inviteFields.shape }),
  z.object({ action: z.literal('pilot'), id, pilot: pilotFields.nullable() }),
  z.object({ action: z.literal('retry_job'), id }),
  z.object({ action: z.literal('feed'), open: z.boolean() }),
]);

export const patchPlatform = route({ requireOperator: true, body: change, rateLimit: 'write' }, async ({ actor, body }) => {
  switch (body.action) {
    case 'update':
      await updateCollege(actor, body.id, body.college);
      return ok({ done: true });
    case 'pause':
    case 'resume':
      await setCollegeStatus(actor, body.id, body.action === 'pause' ? 'paused' : 'active', body.reason);
      return ok({ done: true });
    case 'invite':
      return ok(await invite({ id: actor.id, name: actor.name, role: 'operator' }, { ...body, campus: await collegeKey(body.id) }));
    case 'pilot':
      await setPilot(actor, body.id, body.pilot);
      return ok({ done: true });
    case 'feed':
      await setFeedOpen(actor, body.open);
      return ok({ done: true });
    case 'retry_job':
      await retryJob(body.id);
      return ok({ done: true });
  }
});

/** A college admin's view of their own college: how it looks, and what it uses. */
export const getOwnCollege = route({ requireAdmin: true }, async ({ actor }) => {
  const institute = await instituteFor(actor.campus);
  return ok({
    name: institute.name,
    branding: institute.branding,
    emailDomains: institute.emailDomains,
    hosts: institute.hosts,
    plan: PLANS[institute.plan as keyof typeof PLANS]?.label ?? institute.plan,
    limits: instituteLimits(institute),
    usage: await usageOf(institute),
    metrics: METRIC_META,
  });
});

export const patchOwnCollege = route({ requireAdmin: true, body: brandingFields, rateLimit: 'write' }, async ({ actor, body }) => {
  await brandCollege(actor, body);
  return ok({ css: brandCss(body.colour) });
});
