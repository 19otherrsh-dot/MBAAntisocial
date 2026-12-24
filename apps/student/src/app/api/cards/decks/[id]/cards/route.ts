import { created, route } from '@campus/core/api/handler';
import { addCards, cardsSchema } from '@campus/core/cards/service';
import { objectId } from '@campus/core/routes/schemas';

export const POST = route({ body: cardsSchema, rateLimit: 'write' }, async ({ actor, body, params }) => {
  await addCards(actor, objectId.parse(params.id), body.cards);
  return created({ added: body.cards.length });
});
