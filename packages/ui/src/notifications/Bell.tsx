'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Bell as BellIcon, CheckCheck } from 'lucide-react';
import { cn, timeAgo } from '@campus/core/utils';
import LoadProblem from '../LoadProblem';
import ShowMore from '../ShowMore';
import { api } from '../client/api';
import { useApiQuery } from '../client/hooks';
import { useWayOut } from '../client/useWayOut';
import styles from './bell.module.css';

interface Row {
  _id: string;
  title: string;
  body: string;
  href: string;
  readAt?: string;
  createdAt: string;
}
interface Loaded {
  notifications: Row[];
  unread: number;
  hasMore: boolean;
}

/**
 * The notification bell and its panel. The count belongs to whoever renders
 * this, because each app hears about new ones in its own way; when it goes up
 * while the panel is open, the panel looks again.
 */
export default function Bell({ unread, setUnread, empty }: { unread: number; setUnread: (count: number) => void; empty: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  // Fetched only while the panel is open.
  const { data, error, mutate, refetch } = useApiQuery<Loaded>(open ? '/api/notifications' : null, { limit: 20 });
  const rows = data?.notifications ?? [];

  useWayOut(open, () => setOpen(false));
  // Not a modal, so it gets out of the way as soon as attention moves elsewhere.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!wrap.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [open]);

  // What was just loaded is the truth about how many are unread.
  const loaded = data?.unread;
  const count = useRef(unread);
  useEffect(() => {
    if (loaded !== undefined) setUnread(loaded);
  }, [loaded, setUnread]);
  useEffect(() => {
    const more = unread > count.current;
    count.current = unread;
    if (more && open && loaded !== undefined && unread > loaded) refetch();
  }, [unread, open, loaded, refetch]);

  const readAll = async () => {
    const readAt = new Date().toISOString();
    mutate((current) => ({ ...current, unread: 0, notifications: current.notifications.map((row) => ({ ...row, readAt: row.readAt ?? readAt })) }));
    setUnread(0);
    await api.patch('/api/notifications', { action: 'mark_all_read' }).catch(() => undefined);
  };
  const follow = async (row: Row) => {
    setOpen(false);
    if (!row.readAt) {
      setUnread(Math.max(0, unread - 1));
      await api.patch('/api/notifications', { action: 'mark_read', notificationId: row._id }).catch(() => undefined);
    }
    router.push(row.href);
  };

  return (
    <div className={styles.wrap} ref={wrap}>
      <button type="button" className={styles.button} onClick={() => setOpen(!open)} aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'} aria-expanded={open}>
        <BellIcon size={18} aria-hidden />
        {unread > 0 && <span className={styles.count}>{unread > 9 ? '9+' : unread}</span>}
      </button>
      {open && (
        <div className={styles.panel}>
          <div className={styles.head}>
            <span className={styles.heading}>Notifications</span>
            {unread > 0 && <button type="button" className={styles.all} onClick={readAll}><CheckCheck size={13} aria-hidden /> Mark all read</button>}
          </div>
          <div className={styles.list}>
            {!data && (error ? <LoadProblem error={error} /> : <div className={styles.empty}>Loading…</div>)}
            {data && rows.length === 0 && <div className={styles.empty}>{empty}</div>}
            {rows.map((row) => (
              <button type="button" key={row._id} className={cn(styles.item, !row.readAt && styles.unread)} onClick={() => follow(row)}>
                <span className={styles.text}>
                  <span className={styles.title} style={{ display: 'block' }}>{row.title}</span>
                  {row.body && <span className={styles.body} style={{ display: 'block' }}>{row.body}</span>}
                  <span className={styles.time} style={{ display: 'block' }}>{timeAgo(row.createdAt)}</span>
                </span>
              </button>
            ))}
            {data?.hasMore && (
              <div className={styles.more}>
                <ShowMore
                  when label="Show older"
                  onMore={async () => {
                    const next = await api.get<Loaded>('/api/notifications', { limit: 20, before: rows.at(-1)!.createdAt });
                    mutate((current) => ({ ...next, notifications: [...current.notifications, ...next.notifications] }));
                  }}
                />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
