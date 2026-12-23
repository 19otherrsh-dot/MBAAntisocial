import { ok } from '@campus/core/api/handler';
import { memberRoute } from '@/lib/member';
import { directoryQuery, searchDirectory } from '@/lib/people/directory';

export const GET = memberRoute({ query: directoryQuery, rateLimit: 'directory' }, async ({ member, query }) => ok(await searchDirectory(member, query)));
