import type { ReminderRule } from '../jobs/reminders';
import MentoringProgramme from '../models/MentoringProgramme';
import { ReferralRequest } from '../models/Referral';
import type { NotifyInput } from '../notifications';
import { PLACES } from '../referrals/service';
import { DAY_MS } from '../time';
import { programmePlace } from './programmes';
import { chunksOf } from '../batches';

/** One nudge, after a few days and while an answer still helps. Never a second: they are doing this for nothing. */
const AFTER_DAYS = 3;
const UNTIL_DAYS = 14;
const TITLE = 'A student is waiting to hear from you';
const BODY = 'A yes or a no both help. If now is not a good time, say so and they can ask someone else.';

export const unanswered: ReminderRule = {
  name: 'unanswered',
  async *collect(now) {
    const createdAt = { $lte: new Date(now.getTime() - AFTER_DAYS * DAY_MS), $gt: new Date(now.getTime() - UNTIL_DAYS * DAY_MS) };
    const nudge = (id: unknown, rest: Pick<NotifyInput, 'user' | 'kind' | 'app' | 'href' | 'entityType'>) => ({
      key: `unanswered:${String(id)}`, notification: { ...rest, title: TITLE, body: BODY, entity: String(id) },
    });
    const programmes = MentoringProgramme.find({ status: 'requested', createdAt }).select('mentor').lean().cursor();
    for await (const some of chunksOf(programmes)) yield some.map(({ _id, mentor }) => nudge(_id, { user: mentor, kind: 'programme', entityType: 'programme', ...programmePlace('mentor', String(_id)) }));
    const referrals = ReferralRequest.find({ status: 'asked', createdAt }).select('author').lean().cursor();
    for await (const some of chunksOf(referrals)) yield some.map(({ _id, author }) => nudge(_id, { user: author, kind: 'referral', entityType: 'referral', ...PLACES.author }));
  },
};
