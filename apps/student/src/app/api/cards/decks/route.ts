import { z } from 'zod';
import { created, route } from '@campus/core/api/handler';
import { addStarter, createDeck, deckSchema } from '@campus/core/cards/service';

const body = z.union([z.object({ starter: z.string().max(40) }), deckSchema]);
/** A deck of their own, empty or copied from one of ours. */
export const POST = route({ body, rateLimit: 'write' }, async ({ actor, body }) => created('starter' in body ? await addStarter(actor, body.starter) : await createDeck(actor, body)));
