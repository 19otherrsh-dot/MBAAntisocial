'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import SharedBell from '@campus/ui/notifications/Bell';
import { api } from '@campus/ui/client/api';

/** Looks for news on every page change, which is often enough for people who visit in minutes. */
export default function Bell() {
  const pathname = usePathname();
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    api.get<{ unread: number }>('/api/notifications', { limit: 1 }, controller.signal).then((data) => setUnread(data.unread), () => undefined);
    return () => controller.abort();
  }, [pathname]);
  return <SharedBell unread={unread} setUnread={setUnread} empty="Nothing yet. Requests from students will show up here." />;
}
