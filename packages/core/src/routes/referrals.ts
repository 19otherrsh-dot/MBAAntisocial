import { ok, route, type Actor } from '../api/handler';
import { readCv } from '../referrals/cvs';
import { moveRequest, statusSchema } from '../referrals/service';
import { objectId } from './schemas';

type Admit = (actor: Actor) => void | Promise<void>;

/** Moving a request along, from either app. */
export const requestRoute = (admit: Admit = () => {}) =>
  route({ body: statusSchema, rateLimit: 'write' }, async ({ actor, body, params }) => {
    await admit(actor);
    await moveRequest(actor, objectId.parse(params.id), body.status, body.note);
    return ok({ done: true });
  });

/**
 * A CV, to whoever may read it. Always as a download and never shown in the
 * page: it is a file from a stranger, and this app's address must not vouch for it.
 */
export const cvRoute = (admit: Admit = () => {}) =>
  route({}, async ({ actor, params }) => {
    await admit(actor);
    const { name, data } = await readCv(actor, objectId.parse(params.id));
    return new Response(new Uint8Array(data), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${name}"`,
        'Content-Length': String(data.length),
        'Cache-Control': 'private, no-store',
        'Content-Security-Policy': "default-src 'none'; sandbox",
      },
    });
  });
