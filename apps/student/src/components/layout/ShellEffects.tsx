'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { useMe } from '@/lib/client/me';
import { reconcilePush } from '@/lib/client/push';
import { screenFor } from '@campus/core/analytics/events';

/** Makes sure this browser's notifications belong to whoever is signed in. */
export function PushReconciler() {
  const { me } = useMe();
  const userId = me?.id;
  useEffect(() => {
    if (userId) reconcilePush(userId).catch(() => {});
  }, [userId]);
  return null;
}

/**
 * Reports which screen was opened: one word from a fixed list, to our own
 * server, and only while the person allows it.
 */
export function ScreenReporter() {
  const { me } = useMe();
  const active = Boolean(me?.analyticsAvailable && !me.analyticsOptOut);
  const screen = screenFor(usePathname());
  useEffect(() => {
    if (!active || !screen) return;
    // Plain fetch: this is not a change to the person's data, so the game layer need not hear of it.
    fetch('/api/analytics', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ screen }),
      keepalive: true,
    }).catch(() => {});
  }, [active, screen]);
  return null;
}
