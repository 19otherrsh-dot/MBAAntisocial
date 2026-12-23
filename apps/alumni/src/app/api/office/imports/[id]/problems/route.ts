import { route } from '@campus/core/api/handler';
import { problemFile } from '@/lib/imports/service';

export const GET = route({ requireAlumniOffice: true }, async ({ actor, params }) => {
  const { name, csv } = await problemFile(actor.campus, params.id);
  return new Response(csv, {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${name}"`, 'Cache-Control': 'no-store' },
  });
});
