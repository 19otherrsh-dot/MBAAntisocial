import type { Tone } from '../constants';

export const REFERRAL_STATUSES = ['asked', 'accepted', 'referred', 'interviewing', 'offer', 'not_selected', 'declined', 'withdrawn'] as const;
export type ReferralStatus = (typeof REFERRAL_STATUSES)[number];
/** The alum who posted the opening, and the student who asked. */
export type ReferralSide = 'author' | 'student';

interface StatusInfo {
  label: string;
  tone: Tone;
  /** Still going somewhere. */
  open: boolean;
  /** Whether the alum may read the CV that came with it. */
  cv: boolean;
}
export const REFERRAL_STATUS_META: Record<ReferralStatus, StatusInfo> = {
  asked: { label: 'Waiting for an answer', tone: 'amber', open: true, cv: true },
  accepted: { label: 'Will refer', tone: 'blue', open: true, cv: true },
  referred: { label: 'Referred', tone: 'violet', open: true, cv: true },
  interviewing: { label: 'Interviewing', tone: 'violet', open: true, cv: true },
  offer: { label: 'Offer', tone: 'teal', open: false, cv: false },
  not_selected: { label: 'Not selected', tone: 'slate', open: false, cv: false },
  declined: { label: 'Not this time', tone: 'slate', open: false, cv: false },
  withdrawn: { label: 'Withdrawn', tone: 'slate', open: false, cv: false },
};

const BOTH: readonly ReferralSide[] = ['author', 'student'];
/** What can follow what, and who may say so. Once they are in the process, either side may report how it went. */
const MOVES: Record<ReferralStatus, Partial<Record<ReferralStatus, readonly ReferralSide[]>>> = {
  asked: { accepted: ['author'], declined: ['author'], withdrawn: ['student'] },
  accepted: { referred: ['author'], declined: ['author'], withdrawn: ['student'] },
  referred: { interviewing: BOTH, offer: BOTH, not_selected: BOTH, withdrawn: ['student'] },
  interviewing: { offer: BOTH, not_selected: BOTH, withdrawn: ['student'] },
  offer: {},
  not_selected: {},
  declined: {},
  withdrawn: {},
};

export const nextFor = (status: ReferralStatus, side: ReferralSide): ReferralStatus[] =>
  (Object.entries(MOVES[status]) as Array<[ReferralStatus, readonly ReferralSide[]]>).filter(([, by]) => by.includes(side)).map(([to]) => to);
export const mayBecome = (from: ReferralStatus, to: ReferralStatus, side: ReferralSide): boolean => nextFor(from, side).includes(to);
