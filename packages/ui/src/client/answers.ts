import { api, ApiClientError, errorMessage } from './api';

/**
 * What the server last said, kept while the tab is open.
 *
 * A page someone has seen is drawn at once from here and refreshed behind the
 * scenes, instead of starting from grey boxes on every visit. Two parts of a
 * page asking the same thing share one request.
 *
 * Changing anything on the server drops every answer that is not on screen, and
 * marks the ones that are, so that whoever opens them next asks again. A form is
 * never filled in from before the last save.
 */
export interface Answer {
  data: unknown;
  error: string | null;
  /** When it arrived. */
  at: number;
  /** It did not come, for no reason of ours, and is still being asked for. */
  waiting?: boolean;
}
interface Entry {
  answer: Answer;
  readers: Set<() => void>;
  asking: AbortController | null;
  /** Something was changed since it was asked for. */
  stale?: boolean;
  /** How many times in a row it did not come, and when it is next asked for. */
  missed: number;
  again?: ReturnType<typeof setTimeout>;
  path: string;
  query: Record<string, string>;
}

export const NOTHING: Answer = { data: null, error: null, at: 0 };
/** Asked for twice within this, one request does for both. */
const SAME_MOMENT_MS = 2_000;
/** Older than this, an answer is not worth showing even for a moment. */
const TOO_OLD_MS = 5 * 60_000;
/** Coming back to a tab after this long refreshes what is on it. */
const AWAY_MS = 60_000;
const MOST = 80;
/** How long to leave it each time something does not come. The last one repeats. */
const AGAIN_AFTER_MS = [2_000, 5_000, 15_000, 30_000, 60_000];

const entries = new Map<string, Entry>();

export const keyFor = (path: string, query: string): string => `${path} ${query}`;

function entryFor(key: string, path: string, query: string): Entry {
  let entry = entries.get(key);
  if (!entry) {
    entry = { answer: NOTHING, readers: new Set(), asking: null, missed: 0, path, query: JSON.parse(query) };
    entries.set(key, entry);
    if (entries.size > MOST) for (const [old, { readers }] of entries) if (readers.size === 0 && old !== key) { entries.delete(old); break; }
  }
  return entry;
}

function settle(entry: Entry, answer: Answer): void {
  entry.answer = answer;
  for (const tell of entry.readers) tell();
}

async function ask(entry: Entry): Promise<void> {
  entry.asking?.abort();
  clearTimeout(entry.again);
  entry.stale = false;
  const asking = new AbortController();
  entry.asking = asking;
  try {
    const data = await api.get(entry.path, entry.query, asking.signal);
    if (asking.signal.aborted) return;
    entry.missed = 0;
    settle(entry, { data, error: null, at: Date.now() });
  } catch (caught) {
    if (asking.signal.aborted) return;
    // The server saying no is an answer. Not reaching it is not, so what is known stays on screen.
    const status = caught instanceof ApiClientError ? caught.status : 500;
    const refused = status >= 400 && status < 500;
    if (refused || entry.answer.data === null) settle(entry, { data: null, error: errorMessage(caught), at: Date.now(), waiting: !refused });
    entry.missed = refused ? 0 : entry.missed + 1;
    if (!refused) askLater(entry);
  } finally {
    if (entry.asking === asking) entry.asking = null;
  }
}

/** Asks again after a while, for as long as someone is looking. */
function askLater(entry: Entry): void {
  if (entry.readers.size === 0) return;
  entry.again = setTimeout(() => {
    // A page out of sight is caught up when it is looked at again.
    if (document.visibilityState === 'visible' && !entry.asking) void ask(entry);
  }, AGAIN_AFTER_MS[Math.min(entry.missed, AGAIN_AFTER_MS.length) - 1]);
}

const missing = () => [...entries.values()].filter(({ readers, missed }) => readers.size > 0 && missed > 0);
/** Whether something on screen did not come, and might if asked for again. */
export const someMissed = (): boolean => missing().length > 0;
export function askMissedAgain(): void {
  for (const entry of missing()) if (!entry.asking) void ask(entry);
}

export const answerTo = (key: string): Answer => entries.get(key)?.answer ?? NOTHING;

/** Starts reading, asking the server unless it has only just been asked. Gives the way to stop. */
export function read(key: string, path: string, query: string, tell: () => void): () => void {
  const entry = entryFor(key, path, query);
  const age = Date.now() - entry.answer.at;
  if (entry.answer !== NOTHING && age > TOO_OLD_MS && entry.readers.size === 0) entry.answer = NOTHING;
  entry.readers.add(tell);
  // Even an answer that is on its way may have set out before the change.
  if (entry.stale || (!entry.asking && age > SAME_MOMENT_MS)) void ask(entry);
  return () => {
    entry.readers.delete(tell);
    if (entry.readers.size > 0) return;
    // Nobody is waiting for it any more: a filter moved past, a page left.
    entry.asking?.abort();
    entry.asking = null;
    clearTimeout(entry.again);
    if (entry.answer === NOTHING || entry.answer.error) entries.delete(key);
  };
}

export function askAgain(key: string): void {
  const entry = entries.get(key);
  if (entry) void ask(entry);
}

/** Applies a change on screen without waiting for the server. */
export function change<T>(key: string, updater: (current: T) => T): void {
  const entry = entries.get(key);
  if (entry && entry.answer.data !== null) settle(entry, { ...entry.answer, data: updater(entry.answer.data as T) });
}

export function outdate(): void {
  for (const [key, entry] of entries) {
    if (entry.readers.size === 0) entries.delete(key);
    else entry.stale = true;
  }
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    for (const entry of entries.values()) if (entry.readers.size > 0 && !entry.asking && (entry.missed > 0 || Date.now() - entry.answer.at > AWAY_MS)) void ask(entry);
  });
  window.addEventListener('api:changed', outdate);
  window.addEventListener('online', askMissedAgain);
}
