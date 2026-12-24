import { ok, route } from '@campus/core/api/handler';
import { overview } from '@campus/core/cards/service';

/** What is waiting today, their decks, and what they could add. */
export const GET = route({}, async ({ actor }) => ok(await overview(actor)));
