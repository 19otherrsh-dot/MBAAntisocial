import { ApiError } from '@campus/core/api/errors';
import type { Actor } from '@campus/core/api/handler';
import { memberOf, type Member } from './member';

/** For the routes both apps share, which know nothing of members. */
export const admitMember = async (actor: Actor): Promise<void> => void (await memberOf(actor));

/** Helping students is for people who graduated from here. */
export function assertAlum(member: Member): void {
  if (!member.profile) throw ApiError.forbidden('You are here as staff. Offering help is for people who graduated from here.');
}
