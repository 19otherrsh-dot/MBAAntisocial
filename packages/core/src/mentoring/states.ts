import type { Tone } from '../constants';

export const PROGRAMME_STATUSES = ['requested', 'active', 'declined', 'withdrawn', 'ended'] as const;
export type ProgrammeStatus = (typeof PROGRAMME_STATUSES)[number];
export type ProgrammeSide = 'mentor' | 'student';

export const PROGRAMME_STATUS_META: Record<ProgrammeStatus, { label: string; tone: Tone }> = {
  requested: { label: 'Waiting for an answer', tone: 'amber' },
  active: { label: 'Under way', tone: 'teal' },
  declined: { label: 'Not this time', tone: 'slate' },
  withdrawn: { label: 'Withdrawn', tone: 'slate' },
  ended: { label: 'Finished', tone: 'blue' },
};

/** Who may move a programme from where to where. Anything not here cannot happen. */
export const PROGRAMME_MOVES = {
  accept: { by: ['mentor'], from: 'requested', to: 'active' },
  decline: { by: ['mentor'], from: 'requested', to: 'declined' },
  withdraw: { by: ['student'], from: 'requested', to: 'withdrawn' },
  finish: { by: ['mentor', 'student'], from: 'active', to: 'ended' },
} as const satisfies Record<string, { by: readonly ProgrammeSide[]; from: ProgrammeStatus; to: ProgrammeStatus }>;
export type ProgrammeMove = keyof typeof PROGRAMME_MOVES;
export const PROGRAMME_MOVE_IDS = Object.keys(PROGRAMME_MOVES) as [ProgrammeMove, ...ProgrammeMove[]];

export const mayMove = (move: ProgrammeMove, side: ProgrammeSide, status: ProgrammeStatus): boolean =>
  PROGRAMME_MOVES[move].from === status && (PROGRAMME_MOVES[move].by as readonly ProgrammeSide[]).includes(side);
