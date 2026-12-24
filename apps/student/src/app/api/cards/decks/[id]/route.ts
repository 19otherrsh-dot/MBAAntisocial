import { ok, route } from '@campus/core/api/handler';
import { changeDeck, deckPage, deckSchema, removeDeck } from '@campus/core/cards/service';
import { objectId } from '@campus/core/routes/schemas';

export const GET = route({}, async ({ actor, params }) => ok(await deckPage(actor, objectId.parse(params.id))));
export const PATCH = route({ body: deckSchema, rateLimit: 'write' }, async ({ actor, body, params }) => {
  await changeDeck(actor, objectId.parse(params.id), body);
  return ok({ saved: true });
});
export const DELETE = route({ rateLimit: 'write' }, async ({ actor, params }) => {
  await removeDeck(actor, objectId.parse(params.id));
  return ok({ deleted: true });
});
