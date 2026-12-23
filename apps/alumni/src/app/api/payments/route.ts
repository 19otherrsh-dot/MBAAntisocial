import { ok } from '@campus/core/api/handler';
import { myPayments } from '@campus/core/payments/office';
import { memberRoute } from '@/lib/member';

export const GET = memberRoute({}, async ({ actor }) => ok({ payments: await myPayments(actor.id, actor.campus) }));
