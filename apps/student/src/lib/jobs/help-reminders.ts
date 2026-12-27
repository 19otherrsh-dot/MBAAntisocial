import InterviewSlot from '@campus/core/models/InterviewSlot';
import MentoringProgramme from '@campus/core/models/MentoringProgramme';
import { ReferralRequest } from '@campus/core/models/Referral';
import { programmePlace } from '@campus/core/mentoring/programmes';
import { SESSION_TYPE_META } from '@campus/core/constants';
import { placeFor } from '@campus/core/sessions/service';
import type { ReminderRule } from '@campus/core/jobs/reminders';
import { chunksOf } from '@campus/core/batches';

/** Nudges about help between students and alumni. Each is sent once, to whichever app the person uses. */
const DAY = 86_400_000;
const daysAgo = (now: Date, days: number) => new Date(now.getTime() - days * DAY);

/** A session is over and someone has not said how it went. */
const feedbackRule: ReminderRule = {
  name: 'session_feedback',
  async *collect(now) {
    const over = InterviewSlot.find({
      origin: 'office_hours', status: { $in: ['booked', 'completed'] }, endAt: { $gt: daysAgo(now, 3), $lte: now },
      $or: [{ mentorFeedback: { $exists: false } }, { menteeFeedback: { $exists: false } }],
    }).lean().cursor();
    for await (const slots of chunksOf(over)) yield slots.flatMap((slot) =>
      ([['mentor', slot.mentor, slot.mentorFeedback], ['mentee', slot.bookedBy, slot.menteeFeedback]] as const)
        .filter(([, person, said]) => person && !said)
        .map(([side, person]) => ({
          key: `feedback:${String(slot._id)}:${side}`,
          notification: {
            user: person!, kind: 'feedback_requested' as const, ...placeFor(slot, side), entityType: 'slot', entity: String(slot._id),
            title: `How did your ${SESSION_TYPE_META[slot.sessionType].label.toLowerCase()} go?`,
            body: 'Two quick scores and a line or two.',
          },
        }))
    );
  },
};

/** Two weeks without a word in a programme. Asked once for each silence. */
const checkInRule: ReminderRule = {
  name: 'programme_check_in',
  async *collect(now) {
    const silent = MentoringProgramme.find({
      status: 'active', startedAt: { $lte: daysAgo(now, 14) }, checkIns: { $not: { $elemMatch: { at: { $gt: daysAgo(now, 14) } } } },
    }).select('student checkIns._id').lean().cursor();
    for await (const quiet of chunksOf(silent)) yield quiet.map((programme) => {
      const id = String(programme._id);
      return {
        key: `check-in:${id}:${programme.checkIns.length}`,
        notification: {
          user: programme.student, kind: 'programme' as const, ...programmePlace('student', id), entityType: 'programme', entity: id,
          title: 'Two weeks since you checked in with your mentor', body: 'What has moved, and where are you stuck? A few lines is plenty.',
        },
      };
    });
  },
};

/** A student has been waiting for an answer, or an alum for news. */
const referralRule: ReminderRule = {
  name: 'referral_waiting',
  async *collect(now) {
    const asked = ReferralRequest.find({ status: 'asked', createdAt: { $lte: daysAgo(now, 4), $gt: daysAgo(now, 30) } }).select('author').lean().cursor();
    for await (const unanswered of chunksOf(asked)) yield unanswered.map((request) => ({
      key: `referral-asked:${String(request._id)}`,
      notification: {
        user: request.author, kind: 'referral' as const, app: 'alumni' as const, href: '/help/referrals', entityType: 'referral', entity: String(request._id),
        title: 'A student is waiting to hear about a referral', body: 'A yes or a no both help. They can only have a few requests waiting.',
      },
    }));
    const referred = ReferralRequest.find({ status: { $in: ['referred', 'interviewing'] }, updatedAt: { $lte: daysAgo(now, 21) } }).select('student status').lean().cursor();
    for await (const unreported of chunksOf(referred)) yield unreported.map((request) => ({
      key: `referral-news:${String(request._id)}:${request.status}`,
      notification: {
        user: request.student, kind: 'referral' as const, app: 'student' as const, href: '/referrals?view=mine', entityType: 'referral', entity: String(request._id),
        title: 'Any news on your referral?', body: 'Mark how it went, so the person who put you forward knows.',
      },
    }));
  },
};

export const HELP_RULES: readonly ReminderRule[] = [feedbackRule, checkInRule, referralRule];
