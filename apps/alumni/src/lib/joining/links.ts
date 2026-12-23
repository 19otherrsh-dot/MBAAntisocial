import { ApiError } from '@campus/core/api/errors';
import { env } from '@campus/core/env';
import { instituteFor, type Institute } from '@campus/core/institutes/directory';
import AlumniRecord, { type IAlumniRecord } from '@campus/core/models/AlumniRecord';
import { openLink, peekLink, signLink } from '@campus/core/security/signed';

/**
 * Personal links to join with. A link that was emailed proves its holder can
 * read that mailbox; one an administrator passed on by hand proves only that
 * they were given it. Each is tied to the address on the record, so
 * correcting the address ends every link sent to the wrong one.
 */
export type Handed = 'email' | 'hand';
const CLAIM_DAYS = 60;

export function claimUrl(record: Pick<IAlumniRecord, '_id' | 'email'>, handed: Handed, now = Date.now()): string {
  const expires = Math.floor(now / 1000) + CLAIM_DAYS * 86_400;
  return `${env.APP_URL}/claim?token=${signLink('claim', [String(record._id), handed, String(expires)], record.email)}`;
}

export interface OpenedClaim {
  record: IAlumniRecord;
  handed: Handed;
  institute: Institute;
}

export async function openClaim(token: string): Promise<OpenedClaim> {
  const stale = ApiError.notFound('This link has expired or been replaced. Ask your alumni office for a new one.');
  const [id = ''] = peekLink(token) ?? [];
  const record = /^[0-9a-f]{24}$/.test(id) ? await AlumniRecord.findById(id).lean<IAlumniRecord>() : null;
  const parts = record && openLink('claim', token, record.email);
  if (!record || !parts || Number(parts[2]) * 1000 < Date.now()) throw stale;
  if (record.claimedBy) throw ApiError.conflict('This link has already been used. Sign in instead.');
  if (record.erasureRequestedAt) throw stale;
  const institute = await instituteFor(record.campus);
  if (institute.status !== 'active' || !institute.apps.alumni) throw ApiError.forbidden('That college is not open right now.');
  return { record, handed: parts[1] === 'email' ? 'email' : 'hand', institute };
}

/** The public page behind a college's QR code. */
export const joinUrl = (institute: Pick<Institute, 'slug'>) => `${env.APP_URL}/join/${institute.slug}`;
