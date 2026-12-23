import { after } from 'next/server';
import { z } from 'zod';
import { ok, route } from '@campus/core/api/handler';
import { FIELD_IDS, REQUIRED, type FieldId } from '@/lib/imports/fields';
import { MAX_COLUMNS } from '@/lib/imports/limits';
import { ON_MATCH_IDS } from '@/lib/imports/merge';
import { applyImport, checkImport, discardImport, importProgress, retryImport, undoImport } from '@/lib/imports/service';
import { drainJobs } from '@/lib/jobs';

export const maxDuration = 60;

/** Starts on the work once the answer has gone out, so it does not wait for the scheduler. */
const getGoing = () => after(() => drainJobs(40_000));

export const GET = route({ requireAlumniOffice: true }, async ({ actor, params }) => {
  const progress = await importProgress(actor.campus, params.id);
  // A server that stopped half way is noticed by whoever is watching.
  if (progress.progress && !progress.failed) getGoing();
  return ok(progress);
});

const column = z.number().int().min(0).max(MAX_COLUMNS - 1);
const body = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('check'),
    mapping: z.partialRecord(z.enum(FIELD_IDS as [FieldId, ...FieldId[]]), column).refine((mapping) => REQUIRED.every((id) => mapping[id] !== undefined), 'Choose the columns for name and graduating year.'),
    onMatch: z.enum(ON_MATCH_IDS),
  }),
  z.object({ action: z.enum(['apply', 'undo', 'retry']) }),
]);

export const POST = route({ requireAlumniOffice: true, body, rateLimit: 'write' }, async ({ actor, params: { id }, body }) => {
  switch (body.action) {
    case 'check':
      await checkImport(actor.campus, id, body.mapping, body.onMatch);
      break;
    case 'apply':
      await applyImport(actor.campus, id);
      break;
    case 'undo':
      await undoImport(actor.campus, id);
      break;
    case 'retry':
      await retryImport(actor.campus, id);
  }
  getGoing();
  return ok({ done: true });
});

export const DELETE = route({ requireAlumniOffice: true, rateLimit: 'write' }, async ({ actor, params }) => {
  await discardImport(actor.campus, params.id);
  return ok({ done: true });
});
