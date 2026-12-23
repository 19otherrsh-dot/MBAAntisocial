/** Kinds of help, in the words shown for one and for many. */
export const HELP_KINDS = {
  sessions: ['useful session', 'useful sessions'],
  programmes: ['programme finished', 'programmes finished'],
  referrals: ['referral made', 'referrals made'],
  questions: ['upvoted interview report', 'upvoted interview reports'],
  resources: ['upvoted resource', 'upvoted resources'],
} as const;
export type HelpKind = keyof typeof HELP_KINDS;

/** Highest first. */
const LEVELS = [
  { id: 'pillar', label: 'Pillar', from: 25 },
  { id: 'trusted', label: 'Trusted helper', from: 10 },
  { id: 'helper', label: 'Helper', from: 3 },
] as const;
export type HelpLevel = (typeof LEVELS)[number]['id'];

export interface HelpGiven {
  counts: Record<HelpKind, number>;
  total: number;
  level: { id: HelpLevel; label: string } | null;
}

export function helpLevel(total: number): HelpGiven['level'] {
  const level = LEVELS.find(({ from }) => total >= from);
  return level ? { id: level.id, label: level.label } : null;
}

/** "3 useful sessions, 1 referral made". Empty for someone new, who is simply new. */
export const helpInWords = (help: HelpGiven): string =>
  (Object.keys(HELP_KINDS) as HelpKind[])
    .filter((kind) => help.counts[kind] > 0)
    .map((kind) => `${help.counts[kind]} ${HELP_KINDS[kind][help.counts[kind] === 1 ? 0 : 1]}`)
    .join(', ');
