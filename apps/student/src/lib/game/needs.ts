import CaseComp from '@campus/core/models/CaseComp';
import InterviewQuestion from '@campus/core/models/InterviewQuestion';
import InterviewSlot from '@campus/core/models/InterviewSlot';
import Post from '@campus/core/models/Post';
import { PracticeGroup } from '@campus/core/models/Practice';
import Resource from '@campus/core/models/Resource';
import { FIVE_MINUTES, remember } from '@campus/core/cache';
import { sharedFeedOf } from '@campus/core/feed/reach';
import { startOfDay } from '@campus/core/time';
import type { QuestNeed } from './quests';

/**
 * What a college has none of. Asked about as it stood when the day began, so
 * that the day's three quests stay the same three from morning to night.
 */
const LOOK: Record<QuestNeed, (campus: string, dawn: Date) => Promise<unknown>> = {
  posts: async (campus, dawn) => {
    const seen = { createdAt: { $lt: dawn }, hiddenAt: { $exists: false } };
    return (await Post.exists({ ...seen, campus })) ?? ((await sharedFeedOf(campus)) ? Post.exists({ ...seen, audience: 'everyone' }) : null);
  },
  library: async (campus, dawn) => (await InterviewQuestion.exists({ campus, createdAt: { $lt: dawn } })) ?? Resource.exists({ campus, createdAt: { $lt: dawn } }),
  contests: (campus, dawn) => CaseComp.exists({ archivedAt: { $exists: false }, registrationDeadline: { $gte: dawn }, createdAt: { $lt: dawn }, $or: [{ campuses: { $size: 0 } }, { campuses: campus }] }),
  groups: (campus, dawn) => PracticeGroup.exists({ campus, createdAt: { $lt: dawn } }),
  sessions: (campus, dawn) => InterviewSlot.exists({ campus, status: { $in: ['booked', 'completed'] }, createdAt: { $lt: dawn } }),
};

export const lackingAt = (campus: string, day: string): Promise<ReadonlySet<QuestNeed>> =>
  remember(`quests:${campus}:${day}`, FIVE_MINUTES, async () => {
    const dawn = startOfDay();
    const needs = Object.keys(LOOK) as QuestNeed[];
    const found = await Promise.all(needs.map((need) => LOOK[need](campus, dawn)));
    return new Set(needs.filter((_, index) => !found[index]));
  });
