import { ROLE_TRACK_META, type RoleTrack } from '../constants';

/** What a student is after: what they asked for, and what their pipeline says. */
export interface Wants {
  tracks: readonly RoleTrack[];
  /** Company keys, with the name to show for each. */
  companies: ReadonlyMap<string, string>;
  city: string;
}
export interface Offers {
  tracks: readonly RoleTrack[];
  companies: readonly string[];
  companyKeys: readonly string[];
  city: string;
}

/**
 * One reason two people suit each other. Every point a match is given comes
 * with words for why, so nobody is ranked by something they cannot see.
 */
interface Signal {
  weight: number;
  reason(wants: Wants, offers: Offers): string | null;
}
const sameCity = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

const SIGNALS: readonly Signal[] = [
  {
    weight: 40,
    reason: ({ tracks }, offers) => {
      const shared = offers.tracks.find((track) => tracks.includes(track));
      return shared ? `Works in ${ROLE_TRACK_META[shared].label.toLowerCase()}` : null;
    },
  },
  {
    weight: 35,
    reason: ({ companies }, offers) => {
      const index = offers.companyKeys.findIndex((key) => companies.has(key));
      return index < 0 ? null : `Knows ${offers.companies[index]}`;
    },
  },
  { weight: 15, reason: ({ city }, offers) => (city && offers.city && sameCity(city, offers.city) ? `In ${offers.city}` : null) },
];

export function matchOf(wants: Wants, offers: Offers): { score: number; reasons: string[] } {
  const hits = SIGNALS.flatMap((signal) => {
    const reason = signal.reason(wants, offers);
    return reason ? [{ weight: signal.weight, reason }] : [];
  });
  return { score: hits.reduce((sum, hit) => sum + hit.weight, 0), reasons: hits.map((hit) => hit.reason) };
}
