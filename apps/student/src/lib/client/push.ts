'use client';

import { api } from '@campus/ui/client/api';

/**
 * This browser's side of push notifications.
 *
 * A subscription belongs to a browser, not to an account, so the account it
 * was made for is remembered next to it. That is what stops the next person
 * to sign in on a shared laptop from seeing the last person's notifications.
 */
const OWNER_KEY = 'push-owner';
const SYNCED_KEY = 'push-synced';

export type PushSupport =
  | 'ready'
  /** iPhones allow web push only from an app added to the home screen. */
  | 'install_first'
  | 'blocked'
  | 'unsupported';

export function pushSupport(): PushSupport {
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = window.matchMedia('(display-mode: standalone)').matches;
  if (ios && !standalone) return 'install_first';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported';
  return Notification.permission === 'denied' ? 'blocked' : 'ready';
}

async function currentSubscription(): Promise<PushSubscription | null> {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return null;
  const registration = await navigator.serviceWorker.getRegistration('/');
  return (await registration?.pushManager.getSubscription()) ?? null;
}

/** Whether this browser is set up to notify this person. */
export async function isPushOn(userId: string): Promise<boolean> {
  return localStorage.getItem(OWNER_KEY) === userId && (await currentSubscription()) !== null;
}

function decodeKey(base64url: string): Uint8Array<ArrayBuffer> {
  const base64 = base64url.replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='));
  return Uint8Array.from(raw, (char) => char.charCodeAt(0));
}

async function register(subscription: PushSubscription): Promise<void> {
  const { endpoint, keys } = subscription.toJSON();
  await api.post('/api/me/push', { endpoint, keys });
}

/** Must be called from a tap or click: browsers refuse to ask otherwise. */
export async function turnPushOn(userId: string, publicKey: string): Promise<void> {
  if ((await Notification.requestPermission()) !== 'granted') {
    throw new Error('Notifications are blocked for this site. Allow them in your browser’s site settings, then try again.');
  }
  // `ready` waits forever if nothing was registered, so make sure something is.
  await navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' });
  const worker = await navigator.serviceWorker.ready;
  const subscription = await worker.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: decodeKey(publicKey),
  });
  try {
    await register(subscription);
  } catch (error) {
    await subscription.unsubscribe();
    throw error;
  }
  localStorage.setItem(OWNER_KEY, userId);
}

/** Stops notifications on this device. Best effort: never blocks a sign-out. */
export async function turnPushOff({ tellServer = true } = {}): Promise<void> {
  localStorage.removeItem(OWNER_KEY);
  sessionStorage.removeItem(SYNCED_KEY);
  const subscription = await currentSubscription();
  if (!subscription) return;
  if (tellServer) await api.delete('/api/me/push', undefined, { endpoint: subscription.endpoint }).catch(() => {});
  await subscription.unsubscribe();
}

/** Run once the app knows who is signed in. */
export async function reconcilePush(userId: string): Promise<void> {
  const subscription = await currentSubscription();
  if (!subscription) return;
  if (localStorage.getItem(OWNER_KEY) !== userId) {
    // Left behind by someone else whose session simply ran out.
    await turnPushOff({ tellServer: false });
  } else if (!sessionStorage.getItem(SYNCED_KEY)) {
    // Browsers renew these on their own now and then; keep the server current.
    await register(subscription);
    sessionStorage.setItem(SYNCED_KEY, '1');
  }
}
