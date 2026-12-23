import { createHmac, hkdfSync, timingSafeEqual } from 'node:crypto';
import { env } from '../env';

/**
 * Links that carry their own proof, for emails sent by the thousand: joining
 * from the college's list, and unsubscribing. Nothing is stored per email, so a
 * reminder does not break the link in the first one.
 *
 * Each purpose signs differently, so a link made for one cannot be used for another.
 */
const key = () => Buffer.from(hkdfSync('sha256', env.DATA_ENCRYPTION_KEY ?? env.AUTH_SECRET, 'mbaantisocial', 'signed-links/v1', 32));

function signature(purpose: string, body: string, bound: string): string {
  // A keyed hash over all three, each with its length, so no two inputs read the same.
  const message = [purpose, body, bound].map((part) => `${part.length}:${part}`).join('|');
  return createHmac('sha256', key()).update(message).digest('base64url');
}

/** `bound` is something the link depends on without carrying it: change it, and old links stop working. */
export function signLink(purpose: string, parts: readonly string[], bound = ''): string {
  const body = Buffer.from(JSON.stringify(parts)).toString('base64url');
  return `${body}.${signature(purpose, body, bound)}`;
}

/** What a link says, before checking it. For finding whatever it is bound to; never act on it alone. */
export function peekLink(token: string): string[] | null {
  try {
    const parts: unknown = JSON.parse(Buffer.from(token.split('.')[0], 'base64url').toString('utf8'));
    return Array.isArray(parts) && parts.every((part) => typeof part === 'string') ? parts : null;
  } catch {
    return null;
  }
}

export function openLink(purpose: string, token: string, bound = ''): string[] | null {
  const [body, given] = token.split('.');
  if (!body || !given) return null;
  const expected = Buffer.from(signature(purpose, body, bound));
  const actual = Buffer.from(given);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  return peekLink(token);
}
