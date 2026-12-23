import { route, ok } from '@campus/core/api/handler';
import { campusEngagement } from '@/lib/admin/engagement';

/** Campus engagement for the institute's admins: aggregates only. */
export const GET = route({ requireAdmin: true }, async ({ actor }) => ok(await campusEngagement(actor.campus)));
