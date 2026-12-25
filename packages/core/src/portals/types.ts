import type { CompCategory, RoleTrack, RoundType, SessionType } from '../constants';
import type { PracticeKind } from '../practice/kinds';

export const PORTAL_IDS = ['engineering', 'medicine', 'law', 'management', 'arts', 'general'] as const;
export type PortalId = (typeof PORTAL_IDS)[number];

export interface Course {
  name: string;
  years: number;
}

/** What things are called here. The same page can be about companies in one field and hospitals in another. */
export interface Words {
  /** The part of the menu about life after college. */
  careers: string;
  employer: string;
  /** "a company". */
  anEmployer: string;
  employers: string;
  contests: string;
  contestsHint: string;
  /** One person practising with another. */
  mocks: string;
  mocksHint: string;
  /** What the AI practice is like. */
  aiPractice: string;
  /** Someone who studies here, in a sentence: "a third-year law student". */
  student: string;
}

/**
 * One field of study: its words, tools, career paths and practice. Everything
 * about a field is here, so a new one is a new file and an entry in the list.
 * What everyone shares, such as the feed, messages and alumni, is not.
 */
export interface Portal {
  id: PortalId;
  name: string;
  /** Where there is little room. */
  short: string;
  /** The first line of its public page. */
  promise: string;
  /** Who it is for, in one sentence. */
  forWhom: string;
  /** What is special about it, for that page. */
  highlights: ReadonlyArray<{ title: string; body: string }>;
  colour: string;
  courses: readonly Course[];
  departments: readonly string[];
  /** The year from which people help those below them. The last year always does. */
  seniorFrom: number;
  words: Words;
  tracks: readonly RoleTrack[];
  rounds: readonly RoundType[];
  sessions: readonly SessionType[];
  practice: readonly PracticeKind[];
  contests: readonly CompCategory[];
  /** Exams people here sit after or beside their course. */
  exams: readonly string[];
  terms: readonly string[];
  /** Pages that make no sense in this field. */
  without: readonly string[];
  /** Said wherever people write something others will read. */
  careful?: string;
  ai: {
    /** Who plays the other side: "a consultant on the ward round". */
    interviewer: string;
    /** Who reads CVs. */
    recruiter: string;
    /** What a good line on a CV shows here. */
    evidence: string;
    /** Lines the AI must not cross in this field. */
    limits?: string;
  };
  examples: {
    bio: string;
    seniorBio: string;
    /** What someone writes when they book a senior. */
    ask: string;
    opening: string;
    employer: string;
    role: string;
    /** What a senior writes on a slot. */
    hostNote: string;
    /** A name for a study room. */
    room: string;
    society: string;
  };
}
