import { ok, route } from '@campus/core/api/handler';
import { onePost } from '@/lib/feed/service';
import { objectId } from '@/lib/validation';

export const GET = route({}, async ({ actor, params }) => ok(await onePost(actor, objectId.parse(params.id))));
