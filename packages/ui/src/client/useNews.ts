'use client';

import { useCallback, useEffect, useEffectEvent, useRef } from 'react';

interface Pace {
  /** Between two askings while things are happening. */
  soonestMs: number;
  /** And once it has been quiet for a while. */
  latestMs: number;
}
/** People talking to each other. */
export const TALKING: Pace = { soonestMs: 3_000, latestMs: 30_000 };
/** Something that may turn up at any time, and need not be seen at once. */
export const NOW_AND_THEN: Pace = { soonestMs: 60_000, latestMs: 60_000 };

/** The wait grows with the quiet: after half a minute of it 5 seconds, after three minutes 30. */
const QUIET_SHARE = 6;

/**
 * Keeps asking whether there is anything new, where nothing brings it by
 * itself. `ask` says whether there was. Nothing is asked while the page is out
 * of sight, and coming back to it asks at once. Gives back a way to say that
 * something is happening, such as a message just sent.
 */
export function useNews(active: boolean, ask: () => Promise<boolean>, { soonestMs, latestMs }: Pace): () => void {
  const askNow = useEffectEvent(ask);
  const lastAt = useRef(0);
  const again = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!active) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    lastAt.current = Date.now();

    const wait = () => {
      clearTimeout(timer);
      if (stopped || document.visibilityState !== 'visible') return;
      timer = setTimeout(look, Math.min(latestMs, Math.max(soonestMs, (Date.now() - lastAt.current) / QUIET_SHARE)));
    };
    const look = async () => {
      // Not getting through is said elsewhere, and asked about again here.
      if (await askNow().catch(() => false)) lastAt.current = Date.now();
      wait();
    };
    const back = () => {
      clearTimeout(timer);
      if (document.visibilityState === 'visible') void look();
    };
    again.current = wait;
    wait();
    document.addEventListener('visibilitychange', back);
    return () => {
      stopped = true;
      again.current = null;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', back);
    };
  }, [active, soonestMs, latestMs]);

  return useCallback(() => {
    lastAt.current = Date.now();
    again.current?.();
  }, []);
}
