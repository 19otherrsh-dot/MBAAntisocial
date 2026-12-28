'use client';

import { useCallback, useSyncExternalStore } from 'react';

/**
 * Words someone has not sent yet, kept in this tab by where they were being
 * written, so that looking something up on another page does not lose them.
 * Gone with the tab, and on signing out.
 */
const PREFIX = 'draft:';
const readers = new Map<string, Set<() => void>>();

/** Storage can be blocked. Then a draft lasts as long as the page does. */
const memory = new Map<string, string>();
const read = (key: string): string | null => {
  try { return sessionStorage.getItem(key); } catch { return memory.get(key) ?? null; }
};
function write(key: string, words: string | null): void {
  try {
    if (words === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, words);
  } catch {
    if (words === null) memory.delete(key);
    else memory.set(key, words);
  }
  readers.get(key)?.forEach((tell) => tell());
}

/** Like `useState` for the words in one place. `usual` is what stands there before anyone writes, and putting it back forgets the draft. */
export function useDraft(place: string, usual = ''): [string, (words: string) => void] {
  const key = PREFIX + place;
  const subscribe = useCallback((tell: () => void) => {
    const mine = readers.get(key) ?? new Set();
    readers.set(key, mine.add(tell));
    return () => { mine.delete(tell); if (mine.size === 0) readers.delete(key); };
  }, [key]);
  const words = useSyncExternalStore(subscribe, () => read(key), () => null) ?? usual;
  const set = useCallback((next: string) => write(key, next === usual ? null : next), [key, usual]);
  return [words, set];
}

export function forgetDrafts(): void {
  memory.clear();
  try {
    for (const key of Object.keys(sessionStorage)) if (key.startsWith(PREFIX)) sessionStorage.removeItem(key);
  } catch {
    // Nothing was kept there either.
  }
}
