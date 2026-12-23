import { ok, route } from '@campus/core/api/handler';
import { overview } from '@/lib/records/service';

export const GET = route({ requireAlumniOffice: true }, async ({ actor }) => ok(await overview(actor.campus)));
