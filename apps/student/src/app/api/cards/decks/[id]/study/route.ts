import { ok, route } from '@campus/core/api/handler';
import { followDeck, unfollowDeck } from '@campus/core/cards/service';
import { objectId } from '@campus/core/routes/schemas';

/** Starting and stopping to study a deck, their own or a classmate's. */
export const POST = route({ rateLimit: 'write' }, async ({ actor, params }) => {
  await followDeck(actor, objectId.parse(params.id));
  return ok({ studying: true });
});
export const DELETE = route({ rateLimit: 'write' }, async ({ actor, params }) => {
  await unfollowDeck(actor, objectId.parse(params.id));
  return ok({ studying: false });
});
