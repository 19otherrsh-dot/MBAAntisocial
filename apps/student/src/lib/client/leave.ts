'use client';

import { signOut } from 'next-auth/react';
import { forgetDrafts } from '@campus/ui/client/useDraft';
import { turnPushOff } from './push';

const GIVE_UP_MS = 2000;

/**
 * The one way out of the app. Silences this device first, then ends the
 * session, so a signed-out phone never keeps showing someone's notifications.
 * Capped, because a slow network must not keep anyone signed in.
 */
export async function leave(callbackUrl: string, { sessionAlive = true } = {}): Promise<void> {
  forgetDrafts();
  await Promise.race([
    turnPushOff({ tellServer: sessionAlive }).catch(() => {}),
    new Promise((resolve) => setTimeout(resolve, GIVE_UP_MS)),
  ]);
  await signOut({ callbackUrl });
}
