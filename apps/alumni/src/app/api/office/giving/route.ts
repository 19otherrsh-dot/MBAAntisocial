import { created, ok, route } from '@campus/core/api/handler';
import { appealSchema, createAppeal, givingDesk } from '@campus/core/giving/office';

export const GET = route({ requireAlumniOffice: true }, async ({ actor }) => ok(await givingDesk(actor.campus)));
export const POST = route({ requireAlumniOffice: true, body: appealSchema, rateLimit: 'write' }, async ({ actor, body }) => created(await createAppeal(actor, body)));
