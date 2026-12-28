import type { Types } from 'mongoose';

/**
 * Who a post is for. Each kind says who may read it, who may write to it, and
 * what to call it. Pure: a new audience is a new entry.
 *
 * A post stores its audience as text, e.g. `batch:2021`, so finding what
 * someone may read is one indexed lookup of the audiences they are in.
 */
export interface Reader {
  gradYear: number | null;
  chapters: readonly string[];
  /** Runs the alumni office, so may write to any audience here. Reading is a different matter. */
  isOffice: boolean;
}

interface AudienceKind {
  /** The ones of this kind the reader is in. */
  mine(reader: Reader): string[];
  /** Whether what follows the colon is well formed. */
  valid(value: string): boolean;
  label(value: string, chapterName: (id: string) => string): string;
}

export const AUDIENCES = {
  college: { mine: () => [''], valid: (value) => value === '', label: () => 'Everyone' },
  batch: {
    mine: ({ gradYear }) => (gradYear === null ? [] : [String(gradYear)]),
    valid: (value) => /^(19|20)\d{2}$/.test(value),
    label: (value) => `Batch of ${value}`,
  },
  chapter: {
    mine: ({ chapters }) => [...chapters],
    valid: (value) => /^[0-9a-f]{24}$/.test(value),
    label: (value, chapterName) => chapterName(value),
  },
} as const satisfies Record<string, AudienceKind>;
type Kind = keyof typeof AUDIENCES;

const write = (kind: string, value: string) => (value ? `${kind}:${value}` : kind);

export function parseAudience(audience: string): { kind: Kind; value: string } | null {
  const [kind, value = '', ...extra] = audience.split(':');
  if (extra.length || !Object.hasOwn(AUDIENCES, kind) || !AUDIENCES[kind as Kind].valid(value)) return null;
  return { kind: kind as Kind, value };
}

/** Every audience the reader is part of. */
export const audiencesOf = (reader: Reader): string[] =>
  (Object.keys(AUDIENCES) as Kind[]).flatMap((kind) => AUDIENCES[kind].mine(reader).map((value) => write(kind, value)));

export const mayWriteTo = (reader: Reader, audience: string): boolean =>
  parseAudience(audience) !== null && (reader.isOffice || audiencesOf(reader).includes(audience));

export function audienceLabel(audience: string, chapterName: (id: string) => string): string {
  const parsed = parseAudience(audience);
  return parsed ? AUDIENCES[parsed.kind].label(parsed.value, chapterName) : 'Nobody';
}

/**
 * What someone may read: posts to audiences they are in, and their own.
 *
 * Every line names the college and one thing more, which is how the indexes
 * are laid out. The database then reads the newest of each and stops, where
 * a shorter way of saying it has it sort everything there is.
 */
export const readableBy = (campus: string, reader: Reader, userId: Types.ObjectId) => ({
  hiddenAt: { $exists: false },
  $or: [...audiencesOf(reader).map((audience) => ({ campus, audience })), { campus, author: userId }],
});
