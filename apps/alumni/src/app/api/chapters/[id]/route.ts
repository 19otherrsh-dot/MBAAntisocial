import { ok } from '@campus/core/api/handler';
import { memberRoute } from '@/lib/member';
import { organiserRoute } from '@/lib/organiser';
import { aboutSchema, describeChapter, readChapter } from '@/lib/people/chapters';

export const GET = memberRoute({}, async ({ member, params }) => ok(await readChapter(member, params.id)));
export const PATCH = organiserRoute({ body: aboutSchema, rateLimit: 'write' }, async ({ organiser, params, body }) => {
  await describeChapter(organiser, params.id, body.about);
  return ok({ done: true });
});
