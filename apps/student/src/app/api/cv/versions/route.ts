import { created, route } from '@campus/core/api/handler';
import { versionSchema } from '@campus/core/cv/content';
import { addVersion } from '@campus/core/cv/service';

export const POST = route({ body: versionSchema, rateLimit: 'write' }, async ({ actor, body }) => created(await addVersion(actor, body)));
