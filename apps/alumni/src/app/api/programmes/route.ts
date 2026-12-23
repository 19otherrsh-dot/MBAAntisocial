import { ok } from '@campus/core/api/handler';
import { myProgrammes } from '@campus/core/mentoring/programmes';
import { memberRoute } from '@/lib/member';

export const GET = memberRoute({}, async ({ actor }) => ok({ programmes: await myProgrammes(actor, 'mentor') }));
