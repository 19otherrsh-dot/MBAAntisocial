import { ROUND_TYPE_META, VISIT_KIND_META, type RoundType, type VisitKind } from '@campus/core/constants';
import { companyHref } from '@campus/core/company';
import { DAY_MS, dayKey, daysBetween } from '@campus/core/time';

/**
 * Today's plan during placement season: the few things most worth doing.
 *
 * Each `PlanRule` looks at the same facts and offers suggestions; the list
 * order is the priority. A new kind of advice is a new rule in `PLAN_RULES`.
 * Everything here is pure, so each rule can be tested with plain objects.
 */
export interface PlanFacts {
  now: Date;
  rounds: Array<{
    company: string;
    companyKey: string;
    type: RoundType;
    scheduledAt: Date;
    pending: boolean;
    questionsLogged: number;
  }>;
  visits: Array<{ company: string; companyKey: string; kind: VisitKind; startsAt: Date; venue: string }>;
  /** Companies the student is actively pursuing. */
  tracking: ReadonlySet<string>;
  /** Companies the student has already finished with, one way or another. */
  closed: ReadonlySet<string>;
  /** A mock is booked and still to come. */
  mockBooked: boolean;
  openMockSlots: number;
  /** Group practices: whether they have one coming up, and how many they could join. */
  practiceJoined: boolean;
  practicesOpen: number;
  /** Flashcards waiting today. */
  cardsDue: number;
  aiAvailable: boolean;
  /** Contacts at tracked companies, oldest conversation first. */
  contacts: Array<{ name: string; company: string; lastContactedAt: Date }>;
}

export interface PlanItem {
  id: string;
  title: string;
  detail: string;
  /** When it happens. Sent as a time, not text, so it reads in the viewer's zone like every other time in the app. */
  at?: Date | string;
  href: string;
  action: string;
  /** Has a time on it today or tomorrow. */
  urgent: boolean;
}

export interface PlanRule {
  name: string;
  suggest(facts: PlanFacts): PlanItem[];
}

export const PLAN_LENGTH = 4;
const STALE_CONTACT_DAYS = 21;
const MIN_TRACKED = 3;

const upcoming = (facts: PlanFacts, withinMs: number) =>
  facts.rounds
    .filter((round) => round.pending && round.scheduledAt > facts.now && round.scheduledAt.getTime() - facts.now.getTime() <= withinMs)
    .sort((a, b) => a.scheduledAt.getTime() - b.scheduledAt.getTime());

const roundIsClose: PlanRule = {
  name: 'round_is_close',
  suggest: (facts) =>
    upcoming(facts, 2 * DAY_MS).map((round) => ({
      id: `round:${round.companyKey}:${round.type}`,
      title: `${ROUND_TYPE_META[round.type].label} at ${round.company}`,
      at: round.scheduledAt,
      detail: 'Read what this panel asked your campus.',
      href: companyHref(round.company),
      action: 'Prepare',
      urgent: true,
    })),
};

const visitToday: PlanRule = {
  name: 'visit_today',
  suggest: (facts) =>
    facts.visits
      .filter((visit) => facts.tracking.has(visit.companyKey) && daysBetween(dayKey(facts.now), dayKey(visit.startsAt)) <= 1)
      .map((visit) => ({
        id: `visit:${visit.companyKey}:${visit.startsAt.getTime()}`,
        title: `${visit.company}: ${VISIT_KIND_META[visit.kind].label.toLowerCase()}`,
        at: visit.startsAt,
        detail: visit.venue,
        href: companyHref(visit.company),
        action: 'Details',
        urgent: true,
      })),
};

const debriefRound: PlanRule = {
  name: 'debrief_round',
  suggest: (facts) =>
    facts.rounds
      .filter(
        (round) =>
          round.scheduledAt < facts.now &&
          facts.now.getTime() - round.scheduledAt.getTime() <= 3 * DAY_MS &&
          round.questionsLogged === 0
      )
      .map((round) => ({
        id: `debrief:${round.companyKey}:${round.type}`,
        title: `How did ${round.company} go?`,
        detail: 'Log the outcome and what they asked while you still remember it.',
        href: '/pipeline',
        action: 'Log it',
        urgent: false,
      })),
};

const bookMock: PlanRule = {
  name: 'book_mock',
  suggest: (facts) => {
    if (facts.mockBooked || facts.openMockSlots === 0) return [];
    const next = upcoming(facts, 10 * DAY_MS).find((round) => ROUND_TYPE_META[round.type].practiceWith);
    return [
      {
        id: 'book_mock',
        title: next ? `Book a mock before ${next.company}` : 'Book a mock with a senior',
        detail: `${facts.openMockSlots} open ${facts.openMockSlots === 1 ? 'slot' : 'slots'} on campus right now.`,
        href: '/sessions',
        action: 'See slots',
        urgent: false,
      },
    ];
  },
};

const decideOnVisit: PlanRule = {
  name: 'decide_on_visit',
  suggest: (facts) => {
    const undecided = facts.visits.find((visit) => !facts.tracking.has(visit.companyKey) && !facts.closed.has(visit.companyKey));
    if (!undecided) return [];
    return [
      {
        id: `decide:${undecided.companyKey}`,
        title: `${undecided.company} is coming. Interested?`,
        at: undecided.startsAt,
        detail: `${VISIT_KIND_META[undecided.kind].label}. Track it to get reminders.`,
        href: companyHref(undecided.company),
        action: 'Decide',
        urgent: false,
      },
    ];
  },
};

const trackCompanies: PlanRule = {
  name: 'track_companies',
  suggest: (facts) =>
    facts.tracking.size >= MIN_TRACKED
      ? []
      : [
          {
            id: 'track_companies',
            title: facts.tracking.size === 0 ? 'Pick the companies you are chasing' : 'Widen your list',
            detail: `You are tracking ${facts.tracking.size}. This plan gets better with at least ${MIN_TRACKED}.`,
            href: '/companies',
            action: 'Browse',
            urgent: false,
          },
        ],
};

const followUp: PlanRule = {
  name: 'follow_up',
  suggest: (facts) => {
    const stale = facts.contacts.find(
      (contact) => facts.now.getTime() - contact.lastContactedAt.getTime() > STALE_CONTACT_DAYS * DAY_MS
    );
    if (!stale) return [];
    const weeks = Math.floor((facts.now.getTime() - stale.lastContactedAt.getTime()) / (7 * DAY_MS));
    return [
      {
        id: 'follow_up',
        title: `Write to ${stale.name} at ${stale.company}`,
        detail: `It has been ${weeks} weeks.`,
        href: '/black-book',
        action: 'Open',
        urgent: false,
      },
    ];
  },
};

const practiseTogether: PlanRule = {
  name: 'practise_together',
  suggest: (facts) => {
    if (facts.practiceJoined) return [];
    const next = upcoming(facts, 14 * DAY_MS).find((round) => round.type === 'group_discussion' || round.type === 'case');
    if (!next && facts.practicesOpen === 0) return [];
    return [
      {
        id: 'practise_together',
        title: next ? `Practise a ${next.type === 'case' ? 'case' : 'group discussion'} before ${next.company}` : 'Practise with classmates',
        detail: facts.practicesOpen > 0 ? `${facts.practicesOpen} you can join.` : 'Nobody has set one up yet. It takes a minute.',
        href: '/practice',
        action: facts.practicesOpen > 0 ? 'Join one' : 'Set one up',
        urgent: false,
      },
    ];
  },
};

const reviseCards: PlanRule = {
  name: 'revise_cards',
  suggest: (facts) =>
    facts.cardsDue === 0
      ? []
      : [
          {
            id: 'revise_cards',
            title: `Revise ${facts.cardsDue} ${facts.cardsDue === 1 ? 'card' : 'cards'}`,
            detail: `About ${Math.max(1, Math.round(facts.cardsDue / 5))} ${facts.cardsDue < 8 ? 'minute' : 'minutes'}.`,
            href: '/cards/study',
            action: 'Start',
            urgent: false,
          },
        ],
};

const practiseWithAi: PlanRule = {
  name: 'practise_with_ai',
  suggest: (facts) =>
    facts.aiAvailable
      ? [
          {
            id: 'practise_with_ai',
            title: 'One round with the AI interviewer',
            detail: 'Fifteen minutes, using questions your campus was really asked.',
            href: '/ai-interview',
            action: 'Start',
            urgent: false,
          },
        ]
      : [],
};

export const PLAN_RULES: readonly PlanRule[] = [
  roundIsClose,
  visitToday,
  debriefRound,
  bookMock,
  reviseCards,
  practiseTogether,
  decideOnVisit,
  trackCompanies,
  followUp,
  practiseWithAi,
];

export function buildPlan(facts: PlanFacts, rules: readonly PlanRule[] = PLAN_RULES, limit = PLAN_LENGTH): PlanItem[] {
  const seen = new Set<string>();
  return rules
    .flatMap((rule) => rule.suggest(facts))
    .filter((item) => !seen.has(item.id) && seen.add(item.id))
    .slice(0, limit);
}
