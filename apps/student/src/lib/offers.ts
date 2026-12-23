import { toBand } from '@campus/core/money';
import type { IOffer } from '@campus/core/models/Offer';

/**
 * One anonymous offer report, as anyone may see it: a band rather than the
 * figure, and the month rather than the day. Every page that shows an
 * individual report goes through here, so the promise cannot differ by page.
 */
export function publicOffer(offer: IOffer & { _id: unknown }) {
  return {
    _id: String(offer._id),
    company: offer.company,
    role: offer.role,
    location: offer.location,
    track: offer.track,
    offerType: offer.offerType,
    baseBand: toBand(offer.baseSalary),
    hasBonus: offer.signingBonus > 0,
    // A day plus a company name is enough for a batch to work out who.
    reportedMonth: new Date(offer.createdAt).toISOString().slice(0, 7),
  };
}
export type PublicOffer = ReturnType<typeof publicOffer>;
