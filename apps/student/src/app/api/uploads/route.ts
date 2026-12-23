import { created, route } from '@campus/core/api/handler';
import { beginSchema, beginUpload } from '@campus/core/uploads/service';

/** Permission to send one file straight to the file store. */
export const POST = route({ body: beginSchema, rateLimit: 'upload' }, async ({ actor, body }) => created(await beginUpload(actor, body)));
