import { ok, route } from '@campus/core/api/handler';
import { learningReport } from '@campus/core/lessons/report';

/** How a college's students do in lessons. Counts for groups, and nobody by name. */
export const GET = route({ requireStaff: true }, async ({ actor }) => ok(await learningReport(actor.campus)));
