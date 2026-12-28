import { z } from 'zod';
import { ok, route } from '../api/handler';
import Notification from '../models/Notification';
import { inThisApp, notificationsFor, unreadCount } from '../notifications';
import { objectId } from './schemas';

const querySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  /** For what came before the oldest one on the page. */
  before: z.coerce.date().optional(),
  unreadOnly: z.enum(['true', 'false']).default('false').transform((value) => value === 'true'),
});

/** What someone has been told in this app, newest first. */
export const listNotifications = route({ query: querySchema }, async ({ actor, query }) => {
  const [page, unread] = await Promise.all([notificationsFor(actor.id, query), unreadCount(actor.id)]);
  return ok({ ...page, unread });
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
