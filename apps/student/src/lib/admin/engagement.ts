import { membersOf, membershipAt } from '@campus/core/membership/access';
import { Types } from 'mongoose';
import { instituteFor } from '@campus/core/institutes/directory';
import User from '@campus/core/models/User';
import LedgerEntry from '@campus/core/models/LedgerEntry';
import { OFFICE_ROLES, STAFF_ROLES } from '@campus/core/constants';

/**
 * Campus engagement for the institute: who is using the platform, whether
 * they come back, and which parts they use. Read from the activity ledger,
 * which already records every check-in and action, so nothing extra is
 * tracked about anyone. Aggregates only — no individual's activity is shown.
 */

const DAY = 86_400_000;
const WEEKS = 8;

/** Ledger actions grouped into the features an institute recognises. */
export const FEATURES: Array<{ key: string; label: string; actions: string[] }> = [
  { key: 'checkin', label: 'Daily check-in', actions: ['daily_check_in', 'streak_milestone'] },
  { key: 'tasks', label: 'Tasks', actions: ['task_completed', 'task_completed_on_time'] },
  { key: 'mocks', label: 'Mock interviews', actions: ['mock_hosted', 'mock_attended', 'feedback_given'] },
  { key: 'intel', label: 'Interview intel', actions: ['question_contributed', 'question_upvoted', 'round_logged'] },
  { key: 'lessons', label: 'Lessons', actions: ['lesson_done'] },
  { key: 'ai', label: 'AI practice', actions: ['ai_answer', 'ai_debrief'] },
  { key: 'resources', label: 'Resources', actions: ['resource_shared', 'resource_upvoted'] },
  {
    key: 'feed',
    label: 'Feed and Q&A',
    actions: ['post_created', 'comment_posted', 'reaction_given', 'answer_marked_useful', 'upvote_given'],
  },
  { key: 'comps', label: 'Competitions', actions: ['comp_saved'] },
  { key: 'game', label: 'Quests and path', actions: ['quest_reward', 'chest_reward', 'path_reward'] },
];

export interface Engagement {
  members: number;
  /** Whether alumni are among them. */
  withAlumni: boolean;
  activeThisWeek: number;
  activeLast30Days: number;
  /** Share of last week's active people who came back this week; null with none. */
  returningRate: number | null;
  weeks: Array<{ start: string; active: number; joined: number }>;
  features: Array<{ key: string; label: string; people: number; actions: number }>;
  generatedAt: string;
}

export async function campusEngagement(campus: string, now = new Date()): Promise<Engagement> {
  // Not the staff who run it. Where alumni have an app of their own, how they use it is in the alumni office's report.
  const { apps } = await instituteFor(campus);
  const members = await User.find(membersOf(campus, { role: { $nin: [...STAFF_ROLES, ...OFFICE_ROLES, ...(apps.alumni ? (['alumni'] as const) : [])] } }))
    .select('_id campus batch portal course department years year senior role createdAt memberships')
    .lean()
    // Joined this college, which for a second one is later than the account.
    .then((people) => people.map((person) => ({ _id: person._id, createdAt: membershipAt(person, campus)?.joinedAt ?? person.createdAt })));
  const ids = members.map((member) => member._id as Types.ObjectId);

  const end = now.getTime();
  const start = end - WEEKS * 7 * DAY;
  const since30 = new Date(end - 30 * DAY);

  // Rolling seven-day windows ending now, oldest first.
  const [weekly, features, active30] = await Promise.all([
    LedgerEntry.aggregate<{ _id: number; users: number }>([
      { $match: { user: { $in: ids }, createdAt: { $gte: new Date(start) } } },
      {
        $group: {
          _id: { week: { $floor: { $divide: [{ $subtract: [{ $toLong: '$createdAt' }, start] }, 7 * DAY] } }, user: '$user' },
        },
      },
      { $group: { _id: '$_id.week', users: { $sum: 1 } } },
    ]),
    LedgerEntry.aggregate<{ _id: string; actions: number; people: Types.ObjectId[] }>([
      { $match: { user: { $in: ids }, createdAt: { $gte: since30 } } },
      { $group: { _id: '$action', actions: { $sum: 1 }, people: { $addToSet: '$user' } } },
    ]),
    LedgerEntry.distinct('user', { user: { $in: ids }, createdAt: { $gte: since30 } }),
  ]);

  const byWeek = new Map(weekly.map((row) => [row._id, row.users]));
  const weeks = Array.from({ length: WEEKS }, (_, index) => {
    const from = start + index * 7 * DAY;
    const to = from + 7 * DAY;
    return {
      start: new Date(from).toISOString(),
      active: byWeek.get(index) ?? 0,
      joined: members.filter((member) => {
        const joined = member.createdAt?.getTime() ?? 0;
        return joined >= from && joined < to;
      }).length,
    };
  });

  const [thisWeekUsers, lastWeekUsers] = await Promise.all(
    [0, 1].map((back) =>
      LedgerEntry.distinct('user', {
        user: { $in: ids },
        createdAt: { $gte: new Date(end - (back + 1) * 7 * DAY), $lt: new Date(end - back * 7 * DAY) },
      })
    )
  );
  const thisWeek = new Set(thisWeekUsers.map(String));
  const returning = lastWeekUsers.filter((user) => thisWeek.has(String(user))).length;

  return {
    members: members.length,
    withAlumni: !apps.alumni,
    activeThisWeek: thisWeek.size,
    activeLast30Days: active30.length,
    returningRate: lastWeekUsers.length === 0 ? null : returning / lastWeekUsers.length,
    weeks,
    features: FEATURES.map((feature) => {
      const matching = features.filter((row) => feature.actions.includes(row._id));
      const people = new Set(matching.flatMap((row) => row.people.map(String)));
      return {
        key: feature.key,
        label: feature.label,
        people: people.size,
        actions: matching.reduce((sum, row) => sum + row.actions, 0),
      };
    }).sort((a, b) => b.people - a.people),
    generatedAt: now.toISOString(),
  };
}
