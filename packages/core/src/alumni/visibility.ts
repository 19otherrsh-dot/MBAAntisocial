/**
 * Who may read what on a profile. Pure, and the only place that decides it.
 *
 * Each level states the same rule twice, side by side: `allows` for a profile
 * already in hand, and `where` for a database query. Both are needed. A search
 * for "Infosys" that returned someone who hides their employer would give the
 * employer away without ever printing it.
 */
export interface Viewer {
  userId: string;
  /** Staff who did not graduate from here have none, so they are in nobody's batch. */
  gradYear: number | null;
}

export interface Owner {
  user: unknown;
  gradYear: number;
  visibility: Record<Guarded, Level>;
}

interface LevelRule {
  label: string;
  allows(viewer: Viewer, owner: Owner): boolean;
  /** The profiles this level opens to the viewer, or null when it opens none. */
  where(viewer: Viewer): Record<string, unknown> | null;
}

export const LEVEL_IDS = ['alumni', 'batch', 'me'] as const;
export type Level = (typeof LEVEL_IDS)[number];

export const LEVELS: Record<Level, LevelRule> = {
  alumni: { label: 'All alumni and college staff', allows: () => true, where: () => ({}) },
  batch: {
    label: 'Only my batch',
    allows: (viewer, owner) => viewer.gradYear !== null && viewer.gradYear === owner.gradYear,
    where: (viewer) => (viewer.gradYear === null ? null : { gradYear: viewer.gradYear }),
  },
  me: { label: 'Only me', allows: () => false, where: () => null },
};

/** The fields a person controls, what each covers, and who sees it before they choose. */
export const GUARDED = {
  email: { label: 'Email', covers: ['email'], initial: 'me' },
  phone: { label: 'Phone', covers: ['phone'], initial: 'me' },
  employer: { label: 'Where you work', covers: ['employer', 'jobTitle'], initial: 'alumni' },
} as const satisfies Record<string, { label: string; covers: readonly string[]; initial: Level }>;
export type Guarded = keyof typeof GUARDED;
export const GUARDED_FIELDS = Object.keys(GUARDED) as Guarded[];

export function mayRead(viewer: Viewer, owner: Owner, field: Guarded): boolean {
  // An unknown level is treated as private.
  return String(owner.user) === viewer.userId || Boolean(LEVELS[owner.visibility[field]]?.allows(viewer, owner));
}

/** The profiles whose `field` the viewer may read, as a query. Use it in every filter that looks at that field. */
export function readableWhere(viewer: Viewer, field: Guarded, userId: unknown = viewer.userId): Record<string, unknown> {
  const open = LEVEL_IDS.flatMap((level) => {
    const where = LEVELS[level].where(viewer);
    return where ? [{ [`visibility.${field}`]: level, ...where }] : [];
  });
  return { $or: [{ user: userId }, ...open] };
}

/** A copy with everything the viewer may not read taken out. */
export function redact<T extends Owner>(viewer: Viewer, profile: T): Omit<T, 'visibility'> {
  const copy = { ...profile } as Record<string, unknown>;
  // How private someone is, is itself private.
  delete copy.visibility;
  for (const field of GUARDED_FIELDS) {
    if (!mayRead(viewer, profile, field)) for (const covered of GUARDED[field].covers) delete copy[covered];
  }
  return copy as Omit<T, 'visibility'>;
}
