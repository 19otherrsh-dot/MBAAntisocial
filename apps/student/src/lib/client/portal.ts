'use client';

import { portalOf, type Portal } from '@campus/core/portals';
import { useMe } from './me';

/** The portal of whoever is signed in: its words, and what to offer in lists. */
export const usePortal = (): Portal => portalOf(useMe().me?.portal);

/** What a field offers in a list, plus anything already chosen that it would not, so that nothing chosen disappears. */
export function offered<T extends string>(ids: readonly T[], meta: Readonly<Record<T, { label: string }>>, chosen?: T): Array<{ value: T; label: string }> {
  const all = chosen && !ids.includes(chosen) ? [...ids, chosen] : ids;
  return all.map((value) => ({ value, label: meta[value].label }));
}
