import { route, ok } from '@campus/core/api/handler';
import { FIVE_MINUTES, remember } from '@campus/core/cache';
import { campusEngagement } from '@/lib/admin/engagement';

/** Campus engagement for the institute's admins: aggregates only, worked out from everything the campus did lately. */
export const GET = route({ requireAdmin: true }, async ({ actor }) => ok(await remember(`engagement:${actor.campus}`, FIVE_MINUTES, () => campusEngagement(actor.campus))));
