import { ok } from '@campus/core/api/handler';
import { readAppeal } from '@campus/core/giving/read';
import { memberRoute } from '@/lib/member';

/** The office can look at one before it opens. */
export const GET = memberRoute({}, async ({ actor, member, params }) => ok(await readAppeal({ id: actor.id, campus: actor.campus, gradYear: member.viewer.gradYear }, params.id, actor.isAlumniOffice)));
