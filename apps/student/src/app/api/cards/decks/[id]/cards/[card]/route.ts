import { ok, route } from '@campus/core/api/handler';
import { cardSchema, changeCard, removeCard } from '@campus/core/cards/service';
import { objectId } from '@campus/core/routes/schemas';

export const PATCH = route({ body: cardSchema, rateLimit: 'write' }, async ({ actor, body, params }) => {
  await changeCard(actor, objectId.parse(params.id), objectId.parse(params.card), body);
  return ok({ saved: true });
});
export const DELETE = route({ rateLimit: 'write' }, async ({ actor, params }) => {
  await removeCard(actor, objectId.parse(params.id), objectId.parse(params.card));
  return ok({ deleted: true });
});
