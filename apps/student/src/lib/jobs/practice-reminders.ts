import type { ReminderRule } from '@campus/core/jobs/reminders';
import { PracticeGroup } from '@campus/core/models/Practice';
import { KIND_META, markedBy, RATING_MS, statusOf } from '@campus/core/practice/kinds';
import { formatTime } from '@campus/core/utils';
import { chunksOf } from '@campus/core/batches';

const HOUR = 3_600_000;

const soon: ReminderRule = {
  name: 'practice_soon',
  async *collect(now) {
    const coming = PracticeGroup.find({ startsAt: { $gt: now, $lte: new Date(now.getTime() + 1.25 * HOUR) }, startedAt: { $exists: false }, cancelledAt: { $exists: false } }).lean().cursor();
    for await (const groups of chunksOf(coming)) yield groups.flatMap((group) => group.members.map(({ user }) => ({
      // The time is part of the key, so one that moves is announced again.
      key: `practice:${String(group._id)}:${group.startsAt.getTime()}:${String(user)}`,
      notification: {
        user, kind: 'session_reminder' as const, href: `/practice/${String(group._id)}`, entityType: 'practice', entity: String(group._id),
        title: `${KIND_META[group.kind].label} at ${formatTime(group.startsAt)}`, body: `With ${group.members.length - 1} others. ${group.place}`,
      },
    })));
  },
};

/** The others are waiting for these marks to see their own. */
const marks: ReminderRule = {
  name: 'practice_marks',
  async *collect(now) {
    const over = PracticeGroup.find({ startedAt: { $gt: new Date(now.getTime() - RATING_MS), $lte: now } }).lean().cursor();
    for await (const groups of chunksOf(over)) yield groups.filter((group) => statusOf(group, now) === 'rating').flatMap((group) =>
      group.members.filter((member) => member.hereAt && !member.ratedAt && markedBy(group, String(member.user)).length > 0).map(({ user }) => ({
        key: `practice-marks:${String(group._id)}:${String(user)}`,
        notification: {
          user, kind: 'practice' as const, href: `/practice/${String(group._id)}`, entityType: 'practice', entity: String(group._id),
          title: 'How did they do?', body: 'Two minutes of marks. You see yours once you have given theirs.',
        },
      }))
    );
  },
};

export const PRACTICE_RULES: readonly ReminderRule[] = [soon, marks];
