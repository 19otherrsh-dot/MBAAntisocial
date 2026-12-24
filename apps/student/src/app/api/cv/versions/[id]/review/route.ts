import { ok, route } from '@campus/core/api/handler';
import { objectId } from '@campus/core/routes/schemas';
import { reviewVersion } from '@/lib/cv/studio';

export const GET = route({ rateLimit: 'print' }, async ({ actor, params }) => ok(await reviewVersion(actor, objectId.parse(params.id))));
