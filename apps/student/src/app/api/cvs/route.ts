import { ApiError } from '@campus/core/api/errors';
import { created, ok } from '@campus/core/api/handler';
import { addCv, MAX_CV_BYTES, myCvs } from '@campus/core/referrals/cvs';
import { askingRoute } from '@/lib/help';

export const GET = askingRoute({}, async ({ actor }) => ok({ cvs: await myCvs(actor.id) }));

export const POST = askingRoute({ rateLimit: 'upload' }, async ({ actor, request }) => {
  // Refused on what it says about itself first, so a huge file is never read.
  const declared = Number(request.headers.get('content-length') ?? 0);
  if (!declared) throw ApiError.badRequest('The upload did not say how big it is.');
  if (declared > MAX_CV_BYTES + 10_000) throw ApiError.unprocessable('That file is over 2 MB. Save it smaller and try again.');
  const form = await request.formData().catch(() => null);
  const file = form?.get('file');
  if (!(file instanceof File)) throw ApiError.badRequest('Pick a file to upload.');
  if (file.size > MAX_CV_BYTES) throw ApiError.unprocessable('That file is over 2 MB. Save it smaller and try again.');
  return created({ cv: await addCv(actor, { name: file.name, data: Buffer.from(await file.arrayBuffer()) }) });
});
