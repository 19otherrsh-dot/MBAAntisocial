import { createHmac, hkdfSync, timingSafeEqual } from 'node:crypto';
import { env } from '../env';

/**
 * Short codes for QR images: an id, and proof that we issued it. Nothing extra
 * is stored, so a copy of the database is not a pile of tickets. Shorter than a
 * signed link because a dense QR code is hard to scan at a dim door.
 */
const key = () => Buffer.from(hkdfSync('sha256', env.DATA_ENCRYPTION_KEY ?? env.AUTH_SECRET, 'mbaantisocial', 'qr-codes/v1', 32));
/** 132 bits, far beyond guessing. */
const LENGTH = 22;

const proof = (purpose: string, id: string, version: number) => createHmac('sha256', key()).update(`${purpose}|${id}|${version}`).digest('base64url').slice(0, LENGTH);

/** `version` lets one be replaced: raise it, and codes made before stop working. */
export const makeCode = (purpose: string, id: string, version = 1): string => `${id}.${proof(purpose, id, version)}`;

/** The id a code claims to be for. For finding the version it was made with; never act on it alone. */
export const idInCode = (code: string): string | null => /^([0-9a-f]{24})\.[\w-]{22}$/.exec(code)?.[1] ?? null;

export function isCode(purpose: string, code: string, version = 1): boolean {
  const id = idInCode(code);
  return id !== null && timingSafeEqual(Buffer.from(code), Buffer.from(makeCode(purpose, id, version)));
}
