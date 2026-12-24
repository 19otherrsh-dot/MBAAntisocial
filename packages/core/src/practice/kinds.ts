import type { RubricCriterion } from '../constants';

/** What can be practised with classmates. Pure. A new kind is a new entry here, with its topics in `topics`. */
export const PRACTICE_KINDS = ['gd', 'case'] as const;
export type PracticeKind = (typeof PRACTICE_KINDS)[number];

export interface Phase {
  id: 'prepare' | 'work' | 'close';
  label: string;
  hint: string;
  minutes: number;
}
export interface KindMeta {
  label: string;
  blurb: string;
  seats: { min: number; max: number; usual: number };
  /** Fewest who must turn up. */
  quorum: number;
  /** Choices for the main part, in minutes. */
  lengths: readonly number[];
  phases: (minutes: number) => Phase[];
  rubric: readonly RubricCriterion[];
  /** Whoever runs it has the answers in front of them, so they mark the others and are not marked. */
  led: boolean;
}

export const KIND_META: Record<PracticeKind, KindMeta> = {
  gd: {
    label: 'Group discussion', blurb: 'A topic, a clock, and honest marks from each other.', seats: { min: 4, max: 12, usual: 8 }, quorum: 3, lengths: [10, 15, 20], led: false,
    phases: (minutes) => [
      { id: 'prepare', label: 'Think', hint: 'On your own. Three points and one number.', minutes: 2 },
      { id: 'work', label: 'Discuss', hint: 'Everyone speaks. Nobody moderates.', minutes },
      { id: 'close', label: 'Sum up', hint: 'One person sums up what the group said, including what it disagreed on.', minutes: 2 },
    ],
    rubric: [
      { key: 'content', label: 'Something to say', help: 'Facts, examples or a new angle. Not the same point again.' },
      { key: 'clarity', label: 'Easy to follow', help: 'Short, clear, and finished what they started.' },
      { key: 'listening', label: 'Listened', help: 'Built on others and let them finish.' },
      { key: 'steering', label: 'Moved it on', help: 'Brought people in, or brought it back to the point.' },
    ],
  },
  case: {
    label: 'Case practice', blurb: 'One of you has the answers. The rest crack it.', seats: { min: 2, max: 5, usual: 3 }, quorum: 2, lengths: [20, 30], led: true,
    phases: (minutes) => [
      { id: 'prepare', label: 'Read', hint: 'Read the case, then ask questions before you plan.', minutes: 3 },
      { id: 'work', label: 'Solve', hint: 'Say your structure out loud. Ask for the numbers you need.', minutes },
      { id: 'close', label: 'Recommend', hint: 'The answer first, then why, then what could go wrong.', minutes: 2 },
    ],
    rubric: [
      { key: 'structure', label: 'Structure', help: 'Broke it into parts that did not overlap or leave gaps.' },
      { key: 'numbers', label: 'Numbers', help: 'Set them up right, worked aloud, and checked them.' },
      { key: 'insight', label: 'So what', help: 'Said what each finding meant for the client.' },
      { key: 'clarity', label: 'Clear answer', help: 'Ended with a recommendation someone could act on.' },
    ],
  },
};

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
/** People can arrive, and it can begin, this long before the hour. */
export const EARLY_MS = 30 * MINUTE;
/** Not begun by now, it is not going to be. */
const GIVE_UP_MS = 2 * HOUR;
/** How long people have to mark each other. After this everyone sees what they got. */
export const RATING_MS = 24 * HOUR;

export type PracticeStatus = 'open' | 'running' | 'rating' | 'finished' | 'cancelled' | 'missed';
export interface Timed {
  kind: PracticeKind;
  minutes: number;
  startsAt: Date;
  startedAt?: Date;
  endedAt?: Date;
  cancelledAt?: Date;
  members: ReadonlyArray<{ hereAt?: Date; ratedAt?: Date }>;
}

export const lengthOf = ({ kind, minutes }: Pick<Timed, 'kind' | 'minutes'>): number => KIND_META[kind].phases(minutes).reduce((sum, phase) => sum + phase.minutes, 0) * MINUTE;
export const endOf = (group: Timed): Date | null => (group.startedAt ? (group.endedAt ?? new Date(group.startedAt.getTime() + lengthOf(group))) : null);

/** Where it has got to. Worked out from the clock, so nothing has to run for it to move on. */
export function statusOf(group: Timed, now: Date): PracticeStatus {
  if (group.cancelledAt) return 'cancelled';
  const end = endOf(group);
  if (!end) return now.getTime() > group.startsAt.getTime() + GIVE_UP_MS ? 'missed' : 'open';
  if (now < end) return 'running';
  const here = group.members.filter((member) => member.hereAt);
  // With two at a case, only the one with the answers has anyone to mark.
  const marking = KIND_META[group.kind].led && here.length === 2 ? 1 : here.length;
  return here.filter((member) => member.ratedAt).length >= marking || now.getTime() > end.getTime() + RATING_MS ? 'finished' : 'rating';
}

/** Which part is under way, and when it ends. */
export function phaseAt(group: Timed, now: Date): { phase: Phase; endsAt: Date } | null {
  if (!group.startedAt || statusOf(group, now) !== 'running') return null;
  let end = group.startedAt.getTime();
  for (const phase of KIND_META[group.kind].phases(group.minutes)) {
    end += phase.minutes * MINUTE;
    if (now.getTime() < end) return { phase, endsAt: new Date(end) };
  }
  return null;
}

/** Who someone marks: everyone else who came, except whoever had the answers. */
export const markedBy = (group: { kind: PracticeKind; host: unknown; members: ReadonlyArray<{ user: unknown; hereAt?: Date }> }, id: string): string[] =>
  group.members.filter((member) => member.hereAt).map((member) => String(member.user)).filter((user) => user !== id && !(KIND_META[group.kind].led && user === String(group.host)));
