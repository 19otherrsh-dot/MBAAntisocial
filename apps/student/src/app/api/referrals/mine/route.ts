import { ok } from '@campus/core/api/handler';
import { myRequests } from '@campus/core/referrals/service';
import { askingRoute } from '@/lib/help';

export const GET = askingRoute({}, async ({ actor }) => ok({ requests: await myRequests(actor) }));
