import { z } from 'zod';
import { ok } from '@campus/core/api/handler';
import { cancelEvent, deleteDraft, eventSchema, publishEvent, readRun, updateEvent } from '@campus/core/events/manage';
import { drainSoon } from '@/lib/jobs';
import { organiserRoute } from '@/lib/organiser';

const ACTIONS = { publish: publishEvent, cancel: cancelEvent } as const;

export const GET = organiserRoute({}, async ({ organiser, params }) => ok(await readRun(organiser, params.id)));
export const PATCH = organiserRoute({ body: eventSchema, rateLimit: 'write' }, async ({ organiser, params, body }) => {
  await updateEvent(organiser, params.id, body);
  drainSoon();
  return ok({ done: true });
});
export const POST = organiserRoute({ body: z.object({ action: z.enum(['publish', 'cancel']) }), rateLimit: 'write' }, async ({ organiser, params, body }) => {
  await ACTIONS[body.action](organiser, params.id);
  drainSoon();
  return ok({ done: true });
});
export const DELETE = organiserRoute({ rateLimit: 'write' }, async ({ organiser, params }) => {
  await deleteDraft(organiser, params.id);
  return ok({ done: true });
});
