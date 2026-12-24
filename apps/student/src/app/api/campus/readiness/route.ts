import { ok, route } from '@campus/core/api/handler';
import { readinessFor } from '@/lib/readiness/report';

/** How ready the college's students are, as groups. For institute staff, about their own college. */
export const GET = route({ requireStaff: true, rateLimit: 'figures' }, async ({ actor }) => ok(await readinessFor(actor.campus)));
