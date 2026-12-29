import { chunksOf } from '@campus/core/batches';
import type { ReminderRule } from '@campus/core/jobs/reminders';
import LedgerEntry from '@campus/core/models/LedgerEntry';
import Notification from '@campus/core/models/Notification';
import User from '@campus/core/models/User';
import { dayKey, startOfDay, zonedParts } from '@campus/core/time';

/** Late by more than this, and it would come at an hour nobody asked for. */
const LATE_BY = 3;

/**
 * The one reminder that is about a habit, so it is only for people who asked,
 * at the hour they chose, once a day, and not once they have done a lesson.
 * It says what there is to do and nothing about what they stand to lose.
 */
export const LESSON_TIME: ReminderRule = {
  name: 'lesson_time',
  async *collect(now) {
    const day = dayKey(now);
    const { hour } = zonedParts(now);
    const asked = User.find({ practiceAt: { $gte: Math.max(0, hour - LATE_BY + 1), $lte: hour } }).select('_id').lean().cursor();
    for await (const people of chunksOf(asked)) {
      const ids = people.map(({ _id }) => _id);
      const done = new Set((await LedgerEntry.distinct('user', { user: { $in: ids }, action: 'lesson_done', day })).map(String));
      const waiting = ids.filter((id) => !done.has(String(id)));
      // Yesterday's is no use to anyone, and thirty of them would bury what matters.
      await Notification.deleteMany({ user: { $in: waiting }, kind: 'lesson_time', createdAt: { $lt: startOfDay(now) } });
      yield waiting.map((id) => ({
        key: `lesson:${day}:${String(id)}`,
        notification: { user: String(id), kind: 'lesson_time' as const, title: 'Two minutes for a lesson?', body: 'The next one on your path is ready.', href: '/home' },
      }));
    }
  },
};
