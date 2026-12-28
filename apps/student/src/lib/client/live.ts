'use client';

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { api, ApiClientError, errorMessage } from '@campus/ui/client/api';

/**
 * Data several people are looking at together, asked for again every few
 * seconds while the page is in view. `useApiQuery` starts from nothing each
 * time; this keeps showing what it has until the new answer arrives.
 */
export function useLive<T>(path: string, everyMs: number) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      setData(await api.get<T>(path));
      setError(null);
    } catch (caught) {
      // A dropped connection fixes itself; being told no does not.
      if (caught instanceof ApiClientError && caught.status >= 400 && caught.status < 500) setError(errorMessage(caught));
    }
  }, [path]);
  useEffect(() => {
    let stopped = false;
    const tick = () => { if (!stopped && document.visibilityState === 'visible') void load(); };
    tick();
    const timer = setInterval(tick, everyMs);
    document.addEventListener('visibilitychange', tick);
    return () => { stopped = true; clearInterval(timer); document.removeEventListener('visibilitychange', tick); };
  }, [load, everyMs]);
  return { data, error, setData, reload: load };
}

const everySecond = (onChange: () => void) => { const timer = setInterval(onChange, 1000); return () => clearInterval(timer); };
const thisSecond = () => Math.floor(Date.now() / 1000) * 1000;
/** The time, to the second. For a clock people watch; `useNow` is enough for everything else. */
export const useSeconds = (): number => useSyncExternalStore(everySecond, thisSecond, thisSecond);
