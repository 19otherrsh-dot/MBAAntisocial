import { ok, route } from '@campus/core/api/handler';
import { versionSchema } from '@campus/core/cv/content';
import { changeVersion, removeVersion } from '@campus/core/cv/service';
import { objectId } from '@campus/core/routes/schemas';

export const PATCH = route({ body: versionSchema, rateLimit: 'write' }, async ({ actor, body, params }) => ok(await changeVersion(actor, objectId.parse(params.id), body)));
export const DELETE = route({ rateLimit: 'write' }, async ({ actor, params }) => ok(await removeVersion(actor, objectId.parse(params.id))));
