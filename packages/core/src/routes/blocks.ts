import { z } from 'zod';
import { ok, route } from '../api/handler';
import { blockPerson, blockedBy, unblockPerson } from '../safety/blocks';
import { objectId } from './schemas';

const body = z.object({ person: objectId });

/** Whom someone has blocked, in every app they use. */
export const listBlocks = route({ anyCollege: true }, async ({ actor }) => ok({ people: await blockedBy(actor.id) }));
export const addBlock = route({ body, rateLimit: 'write' }, async ({ actor, body: { person } }) => {
  await blockPerson(actor.id, person);
  return ok({ blocked: true });
});
export const removeBlock = route({ anyCollege: true, body, rateLimit: 'write' }, async ({ actor, body: { person } }) => {
  await unblockPerson(actor.id, person);
  return ok({ blocked: false });
});
