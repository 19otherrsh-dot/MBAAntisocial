import { ok } from '@campus/core/api/handler';
import { myProgrammes } from '@campus/core/mentoring/programmes';
import { askingRoute } from '@/lib/help';

export const GET = askingRoute({}, async ({ actor }) => ok({ programmes: await myProgrammes(actor, 'student') }));
