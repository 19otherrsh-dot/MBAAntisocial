import { ok } from '@campus/core/api/handler';
import { memberRoute } from '@/lib/member';
import { directoryOptions } from '@/lib/people/directory';

export const GET = memberRoute({}, async ({ member }) => ok(await directoryOptions(member)));
