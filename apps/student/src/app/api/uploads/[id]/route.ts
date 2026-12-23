import { ok, route } from '@campus/core/api/handler';
import { finishUpload } from '@campus/core/uploads/service';

export const POST = route({ rateLimit: 'write' }, async ({ actor, params }) => ok(await finishUpload(actor, params.id)));
