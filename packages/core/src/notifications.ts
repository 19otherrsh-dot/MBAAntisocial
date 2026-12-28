import type { Types } from 'mongoose';
import Notification from './models/Notification';
import { isLockedOut } from './membership/access';
import User from './models/User';
import { CURRENT_APP } from './apps';
import type { AppId } from './models/Institute';
import type { NotificationKind } from './constants';
import type { CalendarEvent } from './calendar';
import { CHANNELS, type Delivery } from './notify/channels';

/**
 * Central notification engine (§7).
 *
 * Every module routes through `notify` rather than writing to the collection,
 * so preference checks, self-notification suppression, and copy conventions are
 * enforced once. The in-app record is always written; every other way of
 * reaching someone (realtime, email, push, and whatever comes next) is a channel in
 * `notify/channels.ts`, each deciding for itself whether it carries a kind.
 */

export interface NotifyInput {
  user: string | Types.ObjectId;
  kind: NotificationKind;
  title: string;
  body?: string;
  /** Which app `href` is a page of. This one, unless said otherwise. */
  app?: AppId;
  href?: string;
  entityType?: string;
  entity?: string | Types.ObjectId;
  /** Suppressed when the actor is also the recipient. */
  actor?: string | Types.ObjectId;
  /** Offered as a calendar invite by channels that can carry one (email). */
  calendar?: CalendarEvent;
}

/** Which preference flag, if any, gates each kind. */
const PREFERENCE_GATE: Partial<Record<NotificationKind, keyof PrefFlags>> = {
  session_reminder: 'sessionReminders',
  slot_booked: 'sessionReminders',
  slot_cancelled: 'sessionReminders',
  slot_rescheduled: 'sessionReminders',
  task_due_soon: 'deadlineReminders',
  comp_deadline: 'deadlineReminders',
  company_visit: 'deadlineReminders',
  practice: 'sessionReminders',
  post_reply: 'feedComments',
};

interface PrefFlags {
  sessionReminders: boolean;
  deadlineReminders: boolean;
  feedComments: boolean;
  digest: boolean;
}

export async function notify(input: NotifyInput): Promise<void> {
  const userId = String(input.user);

  // Nobody needs telling about something they just did themselves.
  if (input.actor && String(input.actor) === userId) return;

  const recipient = await User.findById(userId).select('name email notificationPrefs campus batch portal course department years year senior role memberships suspendedAt').lean();
  if (!recipient || isLockedOut(recipient)) return;

  const gate = PREFERENCE_GATE[input.kind];
  if (gate && recipient.notificationPrefs?.[gate] === false) return;

  const notification = await Notification.create({
    user: userId,
    kind: input.kind,
    title: input.title,
    body: input.body ?? '',
    app: input.app ?? CURRENT_APP,
    href: input.href ?? '/home',
    entityType: input.entityType,
    entity: input.entity,
    actor: input.actor,
  });

  const delivery: Delivery = {
    notification,
    recipient: {
      id: userId,
      name: recipient.name,
      email: recipient.email,
      prefs: { email: recipient.notificationPrefs?.email !== false },
    },
    calendar: input.calendar,
  };

  // Independent: one channel failing (a mail outage) never stops another.
  const results = await Promise.allSettled(
    CHANNELS.filter((channel) => channel.accepts(delivery)).map((channel) => channel.send(delivery))
  );
  for (const result of results) {
    if (result.status === 'rejected') console.error('[notify] channel failed:', result.reason);
  }
}

/**
 * Fan-out helper. Failures are isolated per recipient so one bad row cannot
 * abort delivery to everyone else, and never propagate — a notification must
 * not fail the action that triggered it.
 */
export async function notifyMany(inputs: NotifyInput[]): Promise<void> {
  const results = await Promise.allSettled(inputs.map((input) => notify(input)));
  for (const result of results) {
    if (result.status === 'rejected') {
      console.error('[notifications] delivery failed:', result.reason);
    }
  }
}

/** Only what this app can open. Records from before there were two apps are the student app's. */
export const inThisApp = () => ({ app: CURRENT_APP === 'student' ? { $in: ['student' as const, null] } : CURRENT_APP });

/** Past this the bell only says "99+", so there is no need to know. */
export const SHOWN_UNREAD = 100;

/** What someone has been told in this app, newest first, a page at a time. `before` is when the oldest one on the page came. */
export async function notificationsFor(userId: string, { limit, before, unreadOnly }: { limit: number; before?: Date; unreadOnly?: boolean }) {
  const found = await Notification.find({ user: userId, ...inThisApp(), ...(unreadOnly ? { readAt: { $exists: false } } : {}), ...(before ? { createdAt: { $lt: before } } : {}) })
    .sort({ createdAt: -1 }).limit(limit + 1).populate('actor', 'name image').lean();
  return { notifications: found.slice(0, limit).map((row) => ({ ...row, _id: String(row._id) })), hasMore: found.length > limit };
}

export async function unreadCount(userId: string): Promise<number> {
  return Notification.countDocuments({ user: userId, readAt: { $exists: false }, ...inThisApp() }, { limit: SHOWN_UNREAD });
}
