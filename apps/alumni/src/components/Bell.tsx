'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import SharedBell from '@campus/ui/notifications/Bell';
import { api } from '@campus/ui/client/api';
import { NOW_AND_THEN, useNews } from '@campus/ui/client/useNews';

const unreadNow = (signal?: AbortSignal) => api.get<{ unread: number }>('/api/notifications', { limit: 1 }, signal).then(({ unread }) => unread);

/** Looks for news on every page change, and now and then on a page that stays open. */
export default function Bell() {
  const pathname = usePathname();
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    unreadNow(controller.signal).then(setUnread, () => undefined);
    return () => controller.abort();
  }, [pathname]);
  useNews(true, async () => { setUnread(await unreadNow()); return false; }, NOW_AND_THEN);
  return <SharedBell unread={unread} setUnread={setUnread} empty="Nothing yet. Requests from students will show up here." />;
}
