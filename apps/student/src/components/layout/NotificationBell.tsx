'use client';

import Bell from '@campus/ui/notifications/Bell';
import { userChannel } from '@campus/core/realtime';
import { useMe } from '@/lib/client/me';
import { useRealtime } from '@/lib/client/realtime';

export default function NotificationBell() {
  const { unread, setUnread, me } = useMe();
  useRealtime(me?.id ? userChannel(me.id) : null, 'new-notification', () => setUnread(unread + 1));
  return <Bell unread={unread} setUnread={setUnread} empty="Nothing yet. Bookings, feedback, and deadlines will show up here." />;
}
