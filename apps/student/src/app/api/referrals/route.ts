import { z } from 'zod';
import { ApiError } from '@campus/core/api/errors';
import { created, ok } from '@campus/core/api/handler';
import { ROLE_TRACKS } from '@campus/core/constants';
import { releaseCopy } from '@campus/core/referrals/cvs';
import { askForReferral, board } from '@campus/core/referrals/service';
import { objectId } from '@campus/core/routes/schemas';
import { versionToSend } from '@/lib/cv/studio';
import { askingRoute } from '@/lib/help';

const query = z.object({ q: z.string().trim().max(80).optional(), track: z.enum(ROLE_TRACKS).optional(), page: z.coerce.number().int().min(1).max(100).default(1) });
export const GET = askingRoute({ query }, async ({ actor, query }) => ok(await board(actor, query)));

const body = z.object({
  opening: objectId,
  /** One they uploaded, or one of the versions in their CV studio. */
  cv: z.string().regex(/^[0-9a-f]{24}$/i, 'Pick one of your CVs.').optional(),
  version: objectId.optional(),
  note: z.string().trim().min(40, 'Say why you suit the job. They are putting their name to it.').max(1000),
});
export const POST = askingRoute({ body, rateLimit: 'booking' }, async ({ actor, body }) => {
  if (!body.version) return created(await askForReferral(actor, body.opening, { note: body.note, cv: pickedCv(body.cv) }));
  const cv = await versionToSend(actor, body.version);
  try {
    return created(await askForReferral(actor, body.opening, { note: body.note, cv }));
  } catch (error) {
    // It was printed for this request, and there is no request.
    await releaseCopy(cv);
    throw error;
  }
});

function pickedCv(id: string | undefined): string {
  if (!id) throw ApiError.unprocessable('Some fields need fixing.', { cv: 'Pick one of your CVs.' });
  return id;
}
