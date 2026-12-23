import ReminderLog from '../models/ReminderLog';
import { notify, type NotifyInput } from '../notifications';

/**
 * Scheduled reminders.
 *
 * Each kind of reminder is a `ReminderRule`: it finds what is coming up and
 * describes the notifications, keyed. The runner sends each key at most once,
 * ever (see `ReminderLog`). New reminder kinds are new rules; the runner, the
 * dedupe, and the delivery channels do not change.
 *
 * Windows are wide enough to work whether the job runs hourly (best) or once a
 * day (Vercel's free plan): a reminder is sent on the first run inside its
 * window, and never again.
 */
export interface Reminder {
  key: string;
  notification: NotifyInput;
}

export interface ReminderRule {
  name: string;
  collect(now: Date): Promise<Reminder[]>;
}

/** Records the key; false when it was already sent (the unique index refuses it). */
async function claim(key: string): Promise<boolean> {
  try {
    await ReminderLog.create({ key });
    return true;
  } catch (error) {
    if ((error as { code?: number }).code === 11000) return false;
    throw error;
  }
}

export interface ReminderRunResult {
  sent: Record<string, number>;
  skipped: number;
  failed: number;
}

export async function runReminders(now: Date, rules: readonly ReminderRule[]): Promise<ReminderRunResult> {
  const result: ReminderRunResult = { sent: {}, skipped: 0, failed: 0 };

  for (const rule of rules) {
    const reminders = await rule.collect(now);
    result.sent[rule.name] = 0;
    for (const reminder of reminders) {
      if (!(await claim(reminder.key))) {
        result.skipped += 1;
        continue;
      }
      try {
        await notify(reminder.notification);
        result.sent[rule.name] += 1;
      } catch (error) {
        result.failed += 1;
        console.error(`[reminders] ${rule.name} ${reminder.key} failed:`, error);
      }
    }
  }
  return result;
}
