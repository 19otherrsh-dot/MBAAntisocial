import { route, ok, created } from '@campus/core/api/handler';
import Bounty from '@campus/core/models/Bounty';
import { callOff, givePlaceBack, splitsAt, takePlace } from '@/lib/splits/service';
import { createBountySchema, objectId, splitPlaceSchema } from '@/lib/validation';

export const GET = route({}, async ({ actor }) => ok({ bounties: await splitsAt(actor.campus) }));

export const POST = route({ body: createBountySchema, rateLimit: 'post' }, async ({ actor, body }) =>
  // Whoever proposes it takes the first place.
  created({ bounty: await Bounty.create({ ...body, owner: actor.id, campus: actor.campus, slotsFilled: [actor.id] }) })
);

export const PATCH = route({ body: splitPlaceSchema, rateLimit: 'write' }, async ({ actor, body }) => {
  if (body.action === 'take') return ok({ bounty: await takePlace(actor, body.bountyId) });
  await givePlaceBack(actor, body.bountyId);
  return ok({ done: true });
});

export const DELETE = route({ rateLimit: 'write' }, async ({ actor, request }) => {
  await callOff(actor, objectId.parse(new URL(request.url).searchParams.get('id') ?? ''));
  return ok({ done: true });
});
