import { ok, route } from '@campus/core/api/handler';
import { formatSchema } from '@campus/core/cv/format';
import { setFormat } from '@campus/core/cv/service';

/** The placement office says how its students' CVs look. */
export const PUT = route({ body: formatSchema, requireStaff: true, rateLimit: 'write' }, async ({ actor, body }) => {
  await setFormat(actor, body);
  return ok({ saved: true });
});
