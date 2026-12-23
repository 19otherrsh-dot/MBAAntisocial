import { ok } from '@campus/core/api/handler';
import { finishUpload } from '@campus/core/uploads/service';
import { memberRoute } from '@/lib/member';

export const POST = memberRoute({ rateLimit: 'photos' }, async ({ actor, params }) => ok(await finishUpload(actor, params.id)));
