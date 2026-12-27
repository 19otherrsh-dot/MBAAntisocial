/**
 * Remembers answers that take working out and change slowly: how many courses
 * a library covers, a college's running totals. Kept in this server's memory
 * for a short while, so with several servers each works it out for itself, and
 * none of them does so more than once at a time.
 *
 * Never for anything about one person, or anything that decides what someone
 * may see.
 */
interface Remembered {
  until: number;
  value: Promise<unknown>;
}
const MOST = 2_000;
const answers = new Map<string, Remembered>();

export function remember<T>(key: string, forMs: number, workOut: () => Promise<T>, now = Date.now()): Promise<T> {
  const known = answers.get(key);
  if (known && known.until > now) return known.value as Promise<T>;
  // Awaited here, because a database query that is only passed along is asked again by everyone who reads it.
  const value = (async () => await workOut())();
  answers.delete(key);
  answers.set(key, { until: now + forMs, value });
  // A failure is not an answer.
  value.catch(() => { if (answers.get(key)?.value === value) answers.delete(key); });
  // The oldest go first. A Map keeps the order things were added in.
  if (answers.size > MOST) answers.delete(answers.keys().next().value!);
  return value;
}

/** Drops what a change has made wrong, so whoever made it sees it at once. Others do within the time given. */
export function forget(prefix: string): void {
  for (const key of answers.keys()) if (key.startsWith(prefix)) answers.delete(key);
}

export const A_MINUTE = 60_000;
export const FIVE_MINUTES = 5 * A_MINUTE;
