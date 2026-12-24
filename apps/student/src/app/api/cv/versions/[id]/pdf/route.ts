import { route } from '@campus/core/api/handler';
import { objectId } from '@campus/core/routes/schemas';
import { downloadVersion } from '@/lib/cv/studio';

/** One version as a PDF, for its owner. */
export const GET = route({ rateLimit: 'print' }, async ({ actor, params }) => {
  const { data, name } = await downloadVersion(actor, objectId.parse(params.id));
  return new Response(new Uint8Array(data), {
    headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${name}"`, 'Content-Length': String(data.length), 'Cache-Control': 'private, no-store' },
  });
});
