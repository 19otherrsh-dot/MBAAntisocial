import { ok } from '@campus/core/api/handler';
import { memberRoute } from '@/lib/member';
import { personPage } from '@/lib/people/directory';

export const GET = memberRoute({ rateLimit: 'directory' }, async ({ member, params }) => ok(await personPage(member, params.id)));
