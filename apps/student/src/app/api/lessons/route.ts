import { ok, route } from '@campus/core/api/handler';
import { course } from '@campus/core/lessons/service';

/** The whole way through, and how far this person is. */
export const GET = route({}, async ({ actor }) => ok(await course(actor)));
