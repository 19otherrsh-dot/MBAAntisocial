import type { RubricCriterion } from '../constants';

/** What can be practised with classmates. Pure. A new kind is a new entry here, with its topics in `topics`. */
export const PRACTICE_KINDS = ['gd', 'case', 'whiteboard', 'case_presentation', 'moot', 'debate'] as const;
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
  whiteboard: {
    label: 'Whiteboard problem', blurb: 'One of you has the solution. The rest think aloud until they get there.', seats: { min: 2, max: 5, usual: 3 }, quorum: 2, lengths: [20, 30], led: true,
    phases: (minutes) => [
      { id: 'prepare', label: 'Ask', hint: 'What goes in, what comes out, how big, and what may go wrong. No code yet.', minutes: 3 },
      { id: 'work', label: 'Solve', hint: 'Say the simplest thing that works first. Then make it better, out loud.', minutes },
      { id: 'close', label: 'Test it', hint: 'Walk one example through it, then the awkward ones. Say what it costs.', minutes: 3 },
    ],
    rubric: [
      { key: 'questions', label: 'Asked first', help: 'Found out what the problem really was before solving it.' },
      { key: 'approach', label: 'Approach', help: 'Started simple, then improved it for a reason.' },
      { key: 'aloud', label: 'Thought aloud', help: 'You could follow every step, including the wrong turns.' },
      { key: 'checking', label: 'Checked it', help: 'Tried edge cases and knew what it costs in time and space.' },
    ],
  },
  case_presentation: {
    label: 'Case presentation', blurb: 'One of you has an invented case and plays the patient, then the examiner.', seats: { min: 2, max: 6, usual: 3 }, quorum: 2, lengths: [15, 20, 30], led: true,
    phases: (minutes) => [
      { id: 'prepare', label: 'Take the history', hint: 'Ask the one with the case. They answer only what you ask.', minutes: 5 },
      { id: 'work', label: 'Present', hint: 'Summary, findings, what it could be and why, and how you would tell them apart.', minutes },
      { id: 'close', label: 'Be asked', hint: 'The examiner asks. "I do not know, I would look it up" is an answer.', minutes: 5 },
    ],
    rubric: [
      { key: 'history', label: 'History', help: 'Asked in order, missed nothing that mattered, and listened.' },
      { key: 'summary', label: 'Summary', help: 'Two sentences an examiner could repeat.' },
      { key: 'reasoning', label: 'Reasoning', help: 'Gave more than one possibility, and said what is for and against each.' },
      { key: 'manner', label: 'Manner', help: 'Calm, kind to the patient, and honest about what they did not know.' },
    ],
  },
  moot: {
    label: 'Moot', blurb: 'An invented dispute, two sides, and a bench that interrupts.', seats: { min: 3, max: 6, usual: 4 }, quorum: 3, lengths: [20, 30, 40], led: true,
    phases: (minutes) => [
      { id: 'prepare', label: 'Prepare', hint: 'Two issues at most. Your strongest one first.', minutes: 10 },
      { id: 'work', label: 'Argue', hint: 'Half the time each side. Answer the bench at once, then go back to your point.', minutes },
      { id: 'close', label: 'Rebut and close', hint: 'One minute each. What must the court accept for you to win?', minutes: 4 },
    ],
    rubric: [
      { key: 'structure', label: 'Structure', help: 'Said where they were going, and went there.' },
      { key: 'law', label: 'Law', help: 'Used principle and precedent, and was honest about what is against them.' },
      { key: 'bench', label: 'Answering the bench', help: 'Took the question head on, and found the way back.' },
      { key: 'manner', label: 'Court manner', help: 'Courteous, clear, and on time.' },
    ],
  },
  debate: {
    label: 'Debate', blurb: 'Two sides, a clock, and no choosing which side you are on.', seats: { min: 4, max: 8, usual: 6 }, quorum: 4, lengths: [15, 20, 30], led: false,
    phases: (minutes) => [
      { id: 'prepare', label: 'Take sides', hint: 'Odd and even birthdays make the sides. Agree who says what.', minutes: 5 },
      { id: 'work', label: 'Debate', hint: 'Sides take turns. Answer the last speaker before you make your own point.', minutes },
      { id: 'close', label: 'Reply', hint: 'One speaker from each side: why we won, on the points that were really argued.', minutes: 3 },
    ],
    rubric: [
      { key: 'argument', label: 'Argument', help: 'A reason and an example, not a slogan.' },
      { key: 'reply', label: 'Replied', help: 'Answered what was said, at its strongest.' },
      { key: 'delivery', label: 'Delivery', help: 'Clear, paced, and looked up from their notes.' },
      { key: 'team', label: 'Teamwork', help: 'Built on their side instead of repeating it.' },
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
