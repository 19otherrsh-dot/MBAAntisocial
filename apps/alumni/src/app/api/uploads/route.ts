import { created } from '@campus/core/api/handler';
import { beginSchema, beginUpload } from '@campus/core/uploads/service';
import { memberRoute } from '@/lib/member';

/** Permission to send one file straight to the file store. */
export const POST = memberRoute({ body: beginSchema, rateLimit: 'photos' }, async ({ actor, body }) => created(await beginUpload(actor, body)));
