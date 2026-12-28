'use client';

import { noteMissed, noteReached } from './connection';

/**
 * Browser-side API client.
 *
 * Every call funnels through here so the structured error body the routes
 * return (`{ error: { code, message, details } }`) becomes a real thrown error
 * with a usable message, instead of each page reimplementing `res.ok` checks
 * and falling back to a generic "something went wrong".
 */

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  /** Field-level messages from a validation failure, keyed by field path. */
  readonly fieldErrors: Record<string, string>;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.fieldErrors =
      details && typeof details === 'object' && !Array.isArray(details)
        ? (details as Record<string, string>)
        : {};
  }

  /** Nothing came back at all, so whether it was done is not known. */
  get unreachable(): boolean {
    return this.status === 0;
  }

  get isValidation(): boolean {
    return this.status === 422 || this.code === 'validation_failed';
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
  query?: Record<string, string | number | boolean | undefined | null>;
}

/** Longer than any page should need, and shorter than anyone waits. Only for reading: a change may still be going through. */
const READ_WITHIN_MS = 25_000;

/** A fetch that says in our own words why nothing came back. Its status is 0, since there was no answer. */
async function reach(url: string, init: RequestInit): Promise<Response> {
  const giveUp = new AbortController();
  const stop = () => giveUp.abort();
  init.signal?.addEventListener('abort', stop);
  let late = false;
  const timer = init.method === 'GET' ? setTimeout(() => { late = true; stop(); }, READ_WITHIN_MS) : undefined;
  try {
    const response = await fetch(url, { ...init, signal: giveUp.signal });
    noteReached();
    return response;
  } catch (caught) {
    if (init.signal?.aborted) throw caught;
    noteMissed();
    throw new ApiClientError(0, 'unreachable', late ? 'This is taking too long. Check your connection and try again.' : 'We could not reach the server. Check your connection and try again.');
  } finally {
    clearTimeout(timer);
    init.signal?.removeEventListener('abort', stop);
  }
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, signal, query } = options;

  const url = new URL(path, window.location.origin);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null && value !== '') {
      url.searchParams.set(key, String(value));
    }
  }

  const response = await reach(url.toString(), {
    method,
    signal,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });

  // A session that ended elsewhere (signed out everywhere, password changed,
  // suspended): the app shell listens for this and returns to sign-in.
  if (response.status === 401) window.dispatchEvent(new Event('api:unauthorized'));

  if (response.status === 204) return undefined as T;

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    // A non-JSON body means something upstream failed — a proxy error page, a
    // redirect to the login screen — so report the status rather than crashing.
    if (!response.ok) {
      throw new ApiClientError(response.status, 'network', `Request failed (${response.status}).`);
    }
    return undefined as T;
  }

  if (!response.ok) {
    const envelope = (payload as { error?: { code?: string; message?: string; details?: unknown } })
      .error;
    throw new ApiClientError(
      response.status,
      envelope?.code ?? 'unknown',
      envelope?.message ?? 'Something went wrong.',
      envelope?.details
    );
  }

  if (method !== 'GET') {
    // What pages remember may no longer be so. See `answers`.
    window.dispatchEvent(new Event('api:changed'));
    if (!path.startsWith('/api/game')) notifyMutation();
  }
  return payload as T;
}

/**
 * Announces that something changed on the server.
 *
 * The game layer listens and re-reads progress, so XP, quests, and level-ups
 * react to any action anywhere in the app without each page having to know
 * about them. Pages that call `fetch` directly (streams, uploads) call this
 * themselves.
 */
export function notifyMutation(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('api:mutated'));
}

export const api = {
  get: <T>(path: string, query?: RequestOptions['query'], signal?: AbortSignal) =>
    request<T>(path, { method: 'GET', query, signal }),
  post: <T>(path: string, body?: unknown) => request<T>(path, { method: 'POST', body }),
  put: <T>(path: string, body?: unknown) => request<T>(path, { method: 'PUT', body }),
  patch: <T>(path: string, body?: unknown) => request<T>(path, { method: 'PATCH', body }),
  delete: <T>(path: string, query?: RequestOptions['query'], body?: unknown) =>
    request<T>(path, { method: 'DELETE', query, body }),
};

/** True when an AI allowance is used up, rather than something having gone wrong. */
export function isLimitReached(error: unknown): boolean {
  return error instanceof ApiClientError && error.code === 'ai_limit_reached';
}

/** Human-readable message for anything thrown by a request. */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiClientError) return error.message;
  if (error instanceof DOMException && error.name === 'AbortError') return '';
  if (error instanceof Error) return error.message;
  return 'Something went wrong.';
}
