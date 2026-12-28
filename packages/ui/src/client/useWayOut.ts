'use client';

import { useEffect, useEffectEvent } from 'react';

/** Not in TypeScript's own list yet, and not in every browser. */
interface CloseWatcher extends EventTarget { destroy(): void }
type CloseWatcherType = new () => CloseWatcher;

/**
 * Calls `leave` when someone asks to be let out of whatever is on top: Escape,
 * or Back on an Android phone. Without this, Back would leave the page and take
 * a half-written form with it. Where the browser cannot tell us about Back,
 * Escape still works.
 */
export function useWayOut(active: boolean, leave: () => void): void {
  const asked = useEffectEvent(leave);

  useEffect(() => {
    if (!active) return;
    const { CloseWatcher: Watcher } = window as unknown as { CloseWatcher?: CloseWatcherType };

    if (!Watcher) {
      const onKeyDown = (event: KeyboardEvent) => {
        if (event.key !== 'Escape' || event.defaultPrevented) return;
        event.preventDefault();
        asked();
      };
      document.addEventListener('keydown', onKeyDown);
      return () => document.removeEventListener('keydown', onKeyDown);
    }

    let watcher: CloseWatcher;
    const watch = () => {
      watcher = new Watcher();
      // Held open here. Closing is for whoever opened it, who may ask something first.
      watcher.addEventListener('cancel', (event) => {
        if (!event.cancelable) return;
        event.preventDefault();
        asked();
      });
      // The browser insists now and then, so that no page can hold on to Back for ever.
      watcher.addEventListener('close', () => { watch(); asked(); });
    };
    watch();
    return () => watcher.destroy();
  }, [active]);
}
