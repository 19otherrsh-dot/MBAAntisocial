import { created, ok } from '@campus/core/api/handler';
import { give, giveSchema } from '@campus/core/giving/give';
import { listAppeals } from '@campus/core/giving/read';
import { memberRoute } from '@/lib/member';

export const GET = memberRoute({}, async ({ actor }) => ok({ appeals: await listAppeals(actor.campus) }));
export const POST = memberRoute({ body: giveSchema, rateLimit: 'booking' }, async ({ actor, member, body }) => created(await give(actor, member.profile?.gradYear ?? null, body)));
