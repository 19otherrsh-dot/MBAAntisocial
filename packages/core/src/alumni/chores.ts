import { eventTomorrow } from '../events/reminders';
import { expireHolds } from '../events/booking';
import { membershipEnding } from '../dues/reminders';
import type { Chore } from '../jobs/chores';
import { runReminders } from '../jobs/reminders';
import { sweepPayments } from '../payments/settle';
import { canUpload } from '../uploads/store';
import { sweepUploads } from '../uploads/service';

/** What the alumni app does regularly. In this order: a payment that has arrived is noticed before its places are let go. */
export const ALUMNI_CHORES: readonly Chore[] = [
  { name: 'payments', run: () => sweepPayments() },
  { name: 'held places', run: () => expireHolds() },
  { name: 'reminders', run: () => runReminders(new Date(), [eventTomorrow, membershipEnding]) },
  { name: 'unused uploads', run: async () => (canUpload() ? sweepUploads() : 0) },
];
