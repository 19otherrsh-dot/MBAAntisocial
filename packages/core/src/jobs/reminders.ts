import { chunksOf, inParallel } from '../batches';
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
 *
 * A rule gives everything that is due, a part at a time, and never a first few
 * hundred: with a limit, the same ones come first on every run and whoever is
 * after them never hears. A run that is out of time stops, and the next goes
 * quickly past what has been sent.
 */
export interface Reminder {
  key: string;
  notification: NotifyInput;
}

export interface ReminderRule {
  name: string;
  collect(now: Date): AsyncIterable<Reminder[]>;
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

/** Leaves out what has been sent, with one question rather than one for each. */
async function unsent(reminders: Reminder[]): Promise<Reminder[]> {
  const sent = new Set((await ReminderLog.find({ key: { $in: reminders.map(({ key }) => key) } }).select('key -_id').lean()).map(({ key }) => key));
  return reminders.filter(({ key }) => !sent.has(key));
}

/** How many are sent at once. */
const AT_ONCE = 8;
/** Leaves room inside a 60-second limit. */
const BUDGET_MS = 45_000;

export interface ReminderRunResult {
  sent: Record<string, number>;
  skipped: number;
  failed: number;
  /** Ran out of time. The next run carries on. */
  unfinished: boolean;
}

export async function runReminders(now: Date, rules: readonly ReminderRule[], budgetMs = BUDGET_MS): Promise<ReminderRunResult> {
  const result: ReminderRunResult = { sent: {}, skipped: 0, failed: 0, unfinished: false };
  const deadline = Date.now() + budgetMs;

  for (const rule of rules) {
    result.sent[rule.name] = 0;
    for await (const found of rule.collect(now)) {
      for await (const reminders of chunksOf(found)) {
        const fresh = await unsent(reminders);
        result.skipped += reminders.length - fresh.length;
        await inParallel(fresh, AT_ONCE, async ({ key, notification }) => {
          if (Date.now() > deadline) return;
          if (!(await claim(key))) {
            result.skipped += 1;
            return;
          }
          try {
            await notify(notification);
            result.sent[rule.name] += 1;
          } catch (error) {
            result.failed += 1;
            console.error(`[reminders] ${rule.name} ${key} failed:`, error);
          }
        });
      }
      if (Date.now() > deadline) return { ...result, unfinished: true };
    }
  }
  return result;
}
