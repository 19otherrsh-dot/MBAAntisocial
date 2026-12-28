'use client';

import { useSyncExternalStore } from 'react';

/** Whether the server can be reached, as far as the last try or the browser can tell. */
let lost = false;
const readers = new Set<() => void>();

function note(next: boolean): void {
  if (lost === next) return;
  lost = next;
  for (const tell of readers) tell();
}
export const noteReached = () => note(false);
export const noteMissed = () => note(true);

if (typeof window !== 'undefined') {
  window.addEventListener('offline', noteMissed);
  // Taken at its word until something fails again.
  window.addEventListener('online', noteReached);
}

export const useConnectionLost = (): boolean =>
  useSyncExternalStore((tell) => { readers.add(tell); return () => readers.delete(tell); }, () => lost, () => false);
