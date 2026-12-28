'use client';

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { answerTo, askAgain, change, keyFor, NOTHING, read } from './answers';
import { api, ApiClientError, errorMessage } from './api';

interface QueryResult<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  refetch: () => void;
  /** Applies a local change without waiting for a round trip. */
  mutate: (updater: (current: T) => T) => void;
}


/**
 * Reads JSON from an API route, and keeps the page up to date with it.
 *
 * What was last seen is shown at once and refreshed behind it: see `answers`.
 * `loading` is only for when there is nothing to show yet, so asking again
 * never empties the page.
 *
 * Passing `path: null` disables the query entirely — useful for a request that
 * only makes sense once some precondition holds.
 */
export function useApiQuery<T>(
  path: string | null,
  query?: Record<string, string | number | boolean | undefined | null>
): QueryResult<T> {
  // Serialised so it is asked again when a value changes, not on a new object identity.
  const queryKey = useMemo(() => JSON.stringify(query ?? {}), [query]);
  const key = path ? keyFor(path, queryKey) : '';

  const subscribe = useCallback((tell: () => void) => (path ? read(key, path, queryKey, tell) : () => {}), [key, path, queryKey]);
  const answer = useSyncExternalStore(subscribe, () => answerTo(key), () => NOTHING);

  const refetch = useCallback(() => askAgain(key), [key]);
  const mutate = useCallback((updater: (current: T) => T) => change<T>(key, updater), [key]);

  return {
    data: answer.data as T | null,
    // A disabled query is never loading; one in flight has not settled yet,
    // and one that did not come is still being asked for.
    loading: Boolean(path) && (answer === NOTHING || answer.waiting === true),
    error: answer.error,
    refetch,
    mutate,
  };
}

interface Paged {
  pagination: { page: number; hasMore: boolean };
}

/** What `ShowMore` needs to add the next page of a list to the one on screen. */
export function nextPage<T extends Paged>(path: string, query: Record<string, string | number | boolean | undefined | null>, { data, mutate }: Pick<QueryResult<T>, 'data' | 'mutate'>, list: { [K in keyof T]: T[K] extends unknown[] ? K : never }[keyof T]) {
  return {
    when: data?.pagination.hasMore ?? false,
    async onMore() {
      const next = await api.get<T>(path, { ...query, page: data!.pagination.page + 1 });
      mutate((current) => ({ ...current, [list]: [...(current[list] as unknown[]), ...(next[list] as unknown[])], pagination: next.pagination }));
    },
  };
}

interface ActionResult<TArgs extends unknown[], TResult> {
  run: (...args: TArgs) => Promise<TResult | undefined>;
  pending: boolean;
  error: string | null;
  /** Messages for particular fields, when the server refused the form. */
  fieldErrors: Record<string, string>;
  reset: () => void;
}

/**
 * Wraps an async action with pending state and error capture, and drops the
 * result if the component unmounted while it was in flight.
 *
 * `run` intentionally depends on `action`, so a new identity each render is
 * expected. Actions are invoked from event handlers rather than effects, where
 * a stable identity buys nothing and a stale closure would cost correctness.
 */
export function useAction<TArgs extends unknown[], TResult>(
  action: (...args: TArgs) => Promise<TResult>
): ActionResult<TArgs, TResult> {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const run = useCallback(
    async (...args: TArgs) => {
      setPending(true);
      setError(null);
      setFieldErrors({});
      try {
        return await action(...args);
      } catch (caught) {
        if (mounted.current) {
          setError(errorMessage(caught));
          if (caught instanceof ApiClientError) setFieldErrors(caught.fieldErrors);
        }
        return undefined;
      } finally {
        if (mounted.current) setPending(false);
      }
    },
    [action]
  );

  const reset = useCallback(() => setError(null), []);

  return { run, pending, error, fieldErrors, reset };
}

/* ───────────────────────── Clock ───────────────────────── */

const MINUTE_MS = 60_000;

function subscribeToClock(onChange: () => void): () => void {
  const id = setInterval(onChange, MINUTE_MS);
  return () => clearInterval(id);
}

function clockSnapshot(): number {
  return Math.floor(Date.now() / MINUTE_MS) * MINUTE_MS;
}

/**
 * The current time, quantised to the minute.
 *
 * Reading `Date.now()` during render makes a component non-idempotent: the same
 * props produce different output depending on when React happens to re-run it,
 * which breaks under concurrent rendering and can desync from what was
 * hydrated. `useSyncExternalStore` is the sanctioned way to read a mutable
 * external source — here the wall clock — and it re-renders subscribers when
 * the value changes, so "3h left" counts down on its own instead of going stale
 * until something unrelated triggers a render.
 *
 * Quantising to the minute keeps the snapshot referentially stable within each
 * minute, so this costs one render per minute rather than one per tick.
 */
export function useNow(): number {
  return useSyncExternalStore(subscribeToClock, clockSnapshot, clockSnapshot);
}

/* ───────────────────────── Persisted flag ───────────────────────── */

const flagListeners = new Set<() => void>();

function notifyFlagChange() {
  for (const listener of flagListeners) listener();
}

function subscribeToFlags(onChange: () => void): () => void {
  flagListeners.add(onChange);
  // `storage` fires for other tabs, so a preference toggled in one window
  // follows across the rest.
  window.addEventListener('storage', onChange);
  return () => {
    flagListeners.delete(onChange);
    window.removeEventListener('storage', onChange);
  };
}

/**
 * A boolean preference persisted in `localStorage`.
 *
 * Read through `useSyncExternalStore` rather than copied into state by an
 * effect. `localStorage` does not exist on the server, so `getServerSnapshot`
 * returns the default and the client reconciles on hydration — no mismatch, and
 * no cascading render from a `setState` in an effect body.
 */
export function usePersistentFlag(
  storageKey: string,
  defaultValue = false
): [boolean, (value: boolean) => void] {
  const value = useSyncExternalStore(
    subscribeToFlags,
    () => {
      const stored = localStorage.getItem(storageKey);
      return stored === null ? defaultValue : stored === '1';
    },
    () => defaultValue
  );

  const set = useCallback(
    (next: boolean) => {
      localStorage.setItem(storageKey, next ? '1' : '0');
      notifyFlagChange();
    },
    [storageKey]
  );

  return [value, set];
}

/* ───────────────────────── Debounce ───────────────────────── */

/** Delays a rapidly changing value, e.g. a search box feeding a query. */
export function useDebounced<T>(value: T, delayMs = 300): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}
