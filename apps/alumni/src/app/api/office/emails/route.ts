import { after } from 'next/server';
import { z } from 'zod';
import { criteriaSchema } from '@campus/core/alumni/criteria';
import { created, ok, route } from '@campus/core/api/handler';
import { drainJobs } from '@/lib/jobs';
import { objectId } from '@/lib/joining/schemas';
import { audienceSize, campaignSchema, listCampaigns, resumeCampaign, sendTest, startCampaign, stopCampaign } from '@/lib/mail/campaigns';
import { MAIL_KIND_IDS } from '@/lib/mail/recipients';

export const maxDuration = 60;

export const GET = route({ requireAlumniOffice: true }, async ({ actor }) => {
  const emails = await listCampaigns(actor.campus);
  if (emails.some((email) => email.status === 'sending')) after(() => drainJobs(40_000));
  return ok({ emails });
});

const body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('send'), ...campaignSchema.shape }),
  z.object({ action: z.literal('test'), ...campaignSchema.shape }),
  z.object({ action: z.literal('count'), kind: z.enum(MAIL_KIND_IDS), criteria: criteriaSchema }),
  z.object({ action: z.enum(['stop', 'resume']), id: objectId }),
]);

export const POST = route({ requireAlumniOffice: true, body, rateLimit: 'write' }, async ({ actor, body }) => {
  switch (body.action) {
    case 'count':
      return ok({ people: await audienceSize(actor.campus, body.kind, body.criteria) });
    case 'test':
      await sendTest(actor, body);
      return ok({ to: actor.email });
    case 'send': {
      const started = await startCampaign(actor, body);
      after(() => drainJobs(40_000));
      return created(started);
    }
    case 'stop':
      await stopCampaign(actor, body.id);
      return ok({ done: true });
    case 'resume':
      await resumeCampaign(actor, body.id);
      after(() => drainJobs(40_000));
      return ok({ done: true });
  }
});
