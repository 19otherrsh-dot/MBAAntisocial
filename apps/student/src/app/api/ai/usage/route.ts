import { route, ok } from '@campus/core/api/handler';
import { aiMeter } from '@campus/core/ai-usage/meter';

/**
 * How many AI replies the caller has left today. The campus allowance is
 * reported only as spent or not: its size is the institute's business.
 */
export const GET = route({}, async ({ actor }) => {
  const status = await aiMeter.status(actor);
  const person = status.find((quota) => quota.name === 'person')!;
  const campus = status.find((quota) => quota.name === 'campus')!;
  return ok({
    left: campus.left === 0 ? 0 : person.left,
    limit: person.limit,
    campusSpent: campus.left === 0,
  });
});
