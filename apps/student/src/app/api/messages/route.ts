import { seenFrom } from '@campus/core/membership/access';
import { z } from 'zod';
import { route, ok, created } from '@campus/core/api/handler';
import { ApiError } from '@campus/core/api/errors';
import { objectId } from '@/lib/validation';
import { assertCanMessage } from '@/lib/connections';
import User from '@campus/core/models/User';
import { publish } from '@campus/core/pusherServer';
import { userChannel } from '@campus/core/realtime';
import { apartFrom, areApart } from '@campus/core/safety/blocks';
import type { IMessage } from '@campus/core/models/Message';
import { conversationsOf, markRead, messagesSince, sendMessage, threadBetween } from '@campus/core/messaging/conversations';

/**
 * Direct messages, gated by `lib/connections.ts`.
 *
 * The previous implementation had no gate at all: any signed-in user could
 * message any user id, including across campuses, with no prior relationship.
 * That is precisely the unstructured cold-DM behaviour the scheduling module
 * was built to replace, and it bypassed the booking cap protecting seniors.
 */

const querySchema = z.object({
  peerId: objectId.optional(),
  /** For what came before the oldest message on the page. */
  before: z.coerce.date().optional(),
  /** For what has been written since, where nothing brings it by itself. */
  after: z.coerce.date().optional(),
});

const sendSchema = z.object({
  receiverId: objectId,
  content: z.string().trim().min(1, 'Write something first.').max(2000, 'That is too long.'),
});

const shape = (message: IMessage) => ({
  _id: String(message._id),
  sender: String(message.sender),
  receiver: String(message.receiver),
  content: message.content,
  createdAt: message.createdAt,
});

export const GET = route({ query: querySchema }, async ({ actor, query }) => {
  if (!query.peerId) {
    const apart = await apartFrom(actor.id);
    return ok({ conversations: await conversationsOf(actor.id, apart) });
  }

  if (query.after) {
    // What these two wrote to each other is theirs to read. Only a block between them closes it.
    if (await areApart(actor.id, query.peerId)) return ok({ messages: [] });
    const messages = await messagesSince(actor.id, query.peerId, query.after);
    if (messages.some(({ receiver, read }) => !read && String(receiver) === actor.id)) await markRead(actor.id, query.peerId);
    return ok({ messages: messages.map(shape) });
  }

  // Reading a thread requires the same standing as writing one — otherwise the
  // gate only stops people sending, not looking.
  const reason = await assertCanMessage(actor.id, actor.role, query.peerId);

  const [peer, thread] = await Promise.all([
    User.findById(query.peerId).select('name image campus batch portal course department years year senior role memberships').lean(),
    threadBetween(actor.id, query.peerId, query.before),
  ]);
  if (!peer) throw ApiError.notFound('That person could not be found.');

  // Reading back through old messages says nothing about the new ones.
  if (!query.before) await markRead(actor.id, query.peerId);

  /*
   * The peer comes back with the thread so a conversation can be opened before
   * its first message exists. Without it the page could only render threads
   * already in the list, which made it impossible to start one at all.
   */
  const { year, role } = seenFrom(actor.campus, peer);
  return ok({
    peer: { _id: String(peer._id), name: peer.name, image: peer.image ?? '', year, role },
    reason,
    hasEarlier: thread.hasEarlier,
    messages: thread.messages.map(shape),
  });
});

export const POST = route({ body: sendSchema, rateLimit: 'write' }, async ({ actor, body }) => {
  if (body.receiverId === actor.id) {
    throw ApiError.badRequest('You cannot message yourself.');
  }

  await assertCanMessage(actor.id, actor.role, body.receiverId);

  const message = await sendMessage(actor.id, body.receiverId, body.content);

  const populated = {
    _id: String(message._id),
    sender: actor.id,
    senderName: actor.name,
    receiver: body.receiverId,
    content: message.content,
    createdAt: message.createdAt,
  };

  // Realtime delivery is a nicety; the message is already stored and will
  // appear on the recipient's next load regardless.
  await publish(userChannel(body.receiverId), 'new-message', populated);

  return created(populated);
});
