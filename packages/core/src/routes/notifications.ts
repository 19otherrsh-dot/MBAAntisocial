import { z } from 'zod';
import { ok, route } from '../api/handler';
import Notification from '../models/Notification';
import { inThisApp, unreadCount } from '../notifications';
import { objectId } from './schemas';

const querySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  unreadOnly: z.enum(['true', 'false']).default('false').transform((value) => value === 'true'),
});

/** What someone has been told in this app, newest first. */
export const listNotifications = route({ query: querySchema }, async ({ actor, query }) => {
  const filter = { user: actor.id, ...inThisApp(), ...(query.unreadOnly ? { readAt: { $exists: false } } : {}) };
  const [notifications, unread] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).limit(query.limit).populate('actor', 'name image').lean(),
    unreadCount(actor.id),
  ]);
  return ok({ notifications: notifications.map((row) => ({ ...row, _id: String(row._id) })), unread });
});

const actionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('mark_read'), notificationId: objectId }),
  z.object({ action: z.literal('mark_all_read') }),
]);

export const readNotifications = route({ body: actionSchema, rateLimit: 'write' }, async ({ actor, body }) => {
  // Always the caller's own, so somebody else's id simply matches nothing.
  const which = body.action === 'mark_read' ? { _id: body.notificationId } : { ...inThisApp(), readAt: { $exists: false } };
  const result = await Notification.updateMany({ ...which, user: actor.id }, { $set: { readAt: new Date() } });
  return ok({ marked: result.modifiedCount });
});
