import type { NotificationKind } from '../constants';
import type { AppId } from '../models/Institute';
import { generateIcs } from '../calendar';
import { publish } from '../pusherServer';
import { userChannel } from '../realtime';
import { sendEmail } from '../email';
import { appUrl } from '../app-url';
import { APPS } from '../apps';
import { configuredPushSender } from '../push/sender';
import { MongoSubscriptionStore } from '../push/subscriptions';
import type { Delivery, NotificationChannel } from './channel';
import { WebPushChannel } from './push';

export type { Delivery, NotificationChannel, Recipient } from './channel';

/** Live push to the person's open tabs. */
export class RealtimeChannel implements NotificationChannel {
  readonly name = 'realtime';
  accepts({ notification }: Delivery): boolean {
    // Only the student app listens.
    return (notification.app ?? 'student') === 'student';
  }
  async send({ notification, recipient }: Delivery): Promise<void> {
    await publish(userChannel(recipient.id), 'new-notification', notification);
  }
}

/**
 * Email, for the kinds worth interrupting someone's inbox for: things with a
 * time attached. Replies, upvotes and badges stay in the app.
 */
export const EMAIL_KINDS: ReadonlySet<NotificationKind> = new Set<NotificationKind>([
  'slot_booked',
  'slot_cancelled',
  'slot_rescheduled',
  'session_reminder',
  'programme',
  'referral',
  'event',
  'membership',
  'giving',
  'college_plan',
  'enquiry',
  'feedback_requested',
  'task_due_soon',
  'comp_deadline',
  'round_upcoming',
  'company_visit',
  'moderation_action',
]);

/** Where each app keeps the switch for these emails. */
const SWITCHED_OFF: Record<AppId, string> = {
  student: 'You can turn these emails off in your profile, under Notifications.',
  alumni: 'You can turn these emails off on your profile page, under You.',
};

export class EmailChannel implements NotificationChannel {
  readonly name = 'email';
  accepts({ notification, recipient }: Delivery): boolean {
    return recipient.prefs.email && Boolean(recipient.email) && EMAIL_KINDS.has(notification.kind);
  }
  async send({ notification, recipient, calendar }: Delivery): Promise<void> {
    const app = notification.app ?? 'student';
    await sendEmail({
      app,
      to: recipient.email,
      subject: notification.title,
      intro: notification.body ? `${notification.title}. ${notification.body}` : notification.title,
      action: { label: `Open in ${APPS[app].name}`, url: appUrl(app, notification.href || '/home') },
      footnote: SWITCHED_OFF[app],
      attachments: calendar
        ? [{ filename: 'invite.ics', content: generateIcs(calendar), contentType: 'text/calendar; charset=utf-8; method=PUBLISH' }]
        : undefined,
    });
  }
}

export const CHANNELS: readonly NotificationChannel[] = [
  new RealtimeChannel(),
  new EmailChannel(),
  new WebPushChannel(configuredPushSender(), new MongoSubscriptionStore()),
];
