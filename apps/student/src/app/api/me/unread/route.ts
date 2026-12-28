import { ok, route } from '@campus/core/api/handler';
import { unreadMessageCount } from '@campus/core/messaging/conversations';
import { unreadCount } from '@campus/core/notifications';

/** The two numbers in the corner of every page, for a page that has been open a while. */
export const GET = route({}, async ({ actor }) => {
  const [notifications, messages] = await Promise.all([unreadCount(actor.id), unreadMessageCount(actor.id)]);
  return ok({ notifications, messages });
});
