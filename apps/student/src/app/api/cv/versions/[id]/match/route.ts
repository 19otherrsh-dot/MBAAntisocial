import { z } from 'zod';
import { ok, route } from '@campus/core/api/handler';
import { wordsOf } from '@campus/core/cv/content';
import { matchJob, MIN_ADVERT } from '@campus/core/cv/match';
import { versionOf } from '@campus/core/cv/service';
import { objectId } from '@campus/core/routes/schemas';

const body = z.object({ advert: z.string().trim().min(MIN_ADVERT, 'Paste the whole job description. This is too short to compare with.').max(20_000, 'Paste just the job description, up to 20,000 characters.') });

/** Compares a version with a job description. The advert is not kept. */
export const POST = route({ body, rateLimit: 'write' }, async ({ actor, body, params }) => {
  const { content, version } = await versionOf(actor, objectId.parse(params.id));
  return ok(matchJob(body.advert, `${version.headline}\n${wordsOf(content)}`));
});
