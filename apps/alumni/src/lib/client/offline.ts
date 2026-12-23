import { forgetDoors } from '@/lib/door/store';

const PATIENCE = 20_000;

/** Has the service worker keep this page. False where there is none: in development, or in a browser without. */
export async function keepPage(path: string): Promise<boolean> {
  if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return false;
  await navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' });
  const { active } = await navigator.serviceWorker.ready;
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = ({ data }) => resolve(data === true);
    setTimeout(() => resolve(false), PATIENCE);
    active!.postMessage({ keep: path }, [port2]);
  });
}

/** Tickets, cards and guest lists belong to whoever was signed in. Never in the way of signing out. */
export async function forgetKept(): Promise<void> {
  try {
    if ('caches' in window) await Promise.all((await caches.keys()).filter((key) => key.startsWith('pages-')).map((key) => caches.delete(key)));
    await forgetDoors();
  } catch {
    // A browser with storage switched off kept nothing in the first place.
  }
}
