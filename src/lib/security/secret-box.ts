import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes } from 'node:crypto';
import { env } from '@/lib/env';

/**
 * Authenticated encryption for small secrets kept in the database.
 *
 * AES-256-GCM with a fresh IV per value, so a database dump alone yields
 * nothing usable, and a tampered value fails to open rather than decrypting to
 * garbage. Values are versioned (`v1.`) so the scheme can change later without
 * a flag day.
 */

const VERSION = 'v1';

function key(): Buffer {
  if (env.DATA_ENCRYPTION_KEY) return createHash('sha256').update(env.DATA_ENCRYPTION_KEY).digest();
  return Buffer.from(hkdfSync('sha256', env.AUTH_SECRET, 'mbaantisocial', 'data-encryption-key/v1', 32));
}

export function seal(plaintext: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  const body = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [VERSION, iv.toString('base64url'), tag.toString('base64url'), body.toString('base64url')].join('.');
}

/** Returns the plaintext, or null for anything that does not open. */
export function open(sealed: string): string | null {
  const [version, iv, tag, body] = sealed.split('.');
  if (version !== VERSION || !iv || !tag || body === undefined) return null;
  try {
    const decipher = createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64url'));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([decipher.update(Buffer.from(body, 'base64url')), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}
