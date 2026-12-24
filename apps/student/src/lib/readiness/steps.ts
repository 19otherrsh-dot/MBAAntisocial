import { APPLICATION_STAGES, APPLICATION_STAGE_META } from '@campus/core/constants';
import Application from '@campus/core/models/Application';
import Cv from '@campus/core/models/Cv';
import { CardMemory } from '@campus/core/models/Flashcard';
import InterviewSlot from '@campus/core/models/InterviewSlot';
import { PracticeGroup } from '@campus/core/models/Practice';
import { CvFile } from '@campus/core/models/Referral';
import type { PipelineStage, Types } from 'mongoose';

/**
 * What being ready for placements comes down to here. A student sees which of
 * these they have done; staff see how many have, never who. A new step is a
 * new entry in `READINESS_STEPS`, and both pick it up.
 */
export interface ReadinessStep {
  id: string;
  /** To the student. */
  label: string;
  /** To staff, about a group. */
  staffLabel: string;
  href: string;
  /** Who at a college has done it. `only` narrows it to one person. */
  done(campus: string, only?: Types.ObjectId): Promise<unknown[]>;
}

const TARGETS = 3;
const CARDS = 20;
const OPEN = APPLICATION_STAGES.filter((stage) => !APPLICATION_STAGE_META[stage].closed || stage === 'offer');
const mine = (field: string, only?: Types.ObjectId) => (only ? { [field]: only } : {});
/** People with at least this many matching records. */
const withAtLeast = (count: number, person: string): PipelineStage.Group & PipelineStage.Match => ({ $group: { _id: `$${person}`, n: { $sum: 1 } }, $match: { n: { $gte: count } } });
const stages = (match: Record<string, unknown>, count: number, person: string): PipelineStage[] => {
  const { $group, $match } = withAtLeast(count, person);
  return [{ $match: match }, { $group }, { $match }];
};
const ids = (rows: Array<{ _id: unknown }>) => rows.map((row) => row._id);

export const READINESS_STEPS: readonly ReadinessStep[] = [
  {
    id: 'cv', label: 'Have a CV ready to send', staffLabel: 'Has a CV', href: '/cv',
    done: async (campus, only) => (await Promise.all([
      Cv.distinct('user', { campus, ...mine('user', only), 'entries.section': { $in: ['experience', 'projects'] } }), CvFile.distinct('user', { campus, ...mine('user', only) }),
    ])).flat(),
  },
  {
    id: 'targets', label: `Track ${TARGETS} companies you want`, staffLabel: `Tracks ${TARGETS} companies`, href: '/pipeline',
    done: async (campus, only) => ids(await Application.aggregate(stages({ campus, ...mine('user', only), stage: { $in: OPEN } }, TARGETS, 'user'))),
  },
  {
    id: 'mock', label: 'Do a mock with a senior', staffLabel: 'Has done a mock', href: '/sessions',
    done: (campus, only) => InterviewSlot.distinct('bookedBy', { campus, ...mine('bookedBy', only), status: 'completed', sessionType: { $in: ['mock_interview', 'mock_gd'] } }),
  },
  {
    id: 'group', label: 'Practise a group discussion or a case', staffLabel: 'Has practised in a group', href: '/practice',
    done: async (campus, only) => ids(await PracticeGroup.aggregate([
      { $match: { campus, startedAt: { $exists: true }, ...mine('members.user', only) } }, { $unwind: '$members' }, { $match: { 'members.hereAt': { $exists: true }, ...mine('members.user', only) } }, { $group: { _id: '$members.user' } },
    ])),
  },
  {
    id: 'revise', label: `Revise ${CARDS} flashcards`, staffLabel: `Has revised ${CARDS} cards`, href: '/cards',
    // A card has no college of its own to filter by here, so who counts is settled by the caller, who knows the college's students.
    done: async (_campus, only) => ids(await CardMemory.aggregate(stages(mine('user', only), CARDS, 'user'))),
  },
];

/** This many of the steps makes someone ready. */
export const READY_AT = 4;
