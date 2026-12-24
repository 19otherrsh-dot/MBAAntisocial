import { eventTomorrow } from '../events/reminders';
import { expireHolds } from '../events/booking';
import { membershipEnding } from '../dues/reminders';
import { giftDue, STANDING_GIFTS, UNPAID_GIFTS } from '../giving/chores';
import type { Chore } from '../jobs/chores';
import { unanswered } from '../mentoring/reminders';
import { runReminders } from '../jobs/reminders';
import { sweepPayments } from '../payments/settle';
import { UNUSED_UPLOADS } from '../uploads/service';

/** What the alumni app does regularly. In this order: a payment that has arrived is noticed before its places are let go. */
export const ALUMNI_CHORES: readonly Chore[] = [
  { name: 'payments', run: () => sweepPayments() },
  { name: 'held places', run: () => expireHolds() },
  STANDING_GIFTS,
  UNPAID_GIFTS,
  { name: 'reminders', run: () => runReminders(new Date(), [eventTomorrow, membershipEnding, unanswered, giftDue]) },
  UNUSED_UPLOADS,
];
