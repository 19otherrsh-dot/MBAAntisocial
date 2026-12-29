import type { NotificationKind } from '../constants';
import type { PushSender } from '../push/sender';
import type { SubscriptionStore } from '../push/subscriptions';
import type { Delivery, NotificationChannel } from './channel';

/**
 * What is worth making a phone buzz for: something with a time attached, or a
 * person waiting on you. Badges, upvotes and streaks stay in the app — the
 * product promises not to nag.
 */
export const PUSH_KINDS: ReadonlySet<NotificationKind> = new Set<NotificationKind>([
  'slot_booked',
  'slot_cancelled',
  'slot_rescheduled',
  'session_reminder',
  'feedback_received',
  'programme',
  'referral',
  'task_due_soon',
  'comp_deadline',
  'round_upcoming',
  'company_visit',
  'post_reply',
  'split',
  'moderation_action',
  // Only ever sent to people who asked for it, and when.
  'lesson_time',
]);

export interface PushMessage {
  title: string;
  body: string;
  href: string;
  /** A newer message with the same tag replaces the older one on screen. */
  tag: string;
}

/** Sends to every device a person has, forgetting the ones that are gone. Returns how many were reached. */
export async function deliverPush(
  sender: PushSender,
  store: SubscriptionStore,
  userId: string,
  message: PushMessage
): Promise<number> {
  const targets = await store.forUser(userId);
  // Push services cap a message at 4 KB.
  const payload = JSON.stringify({ ...message, title: message.title.slice(0, 200), body: message.body.slice(0, 500) });
  const outcomes = await Promise.all(
    targets.map(async (target) => {
      const outcome = await sender.send(target, payload);
      if (outcome === 'gone') await store.remove(target.endpoint);
      return outcome;
    })
  );
  return outcomes.filter((outcome) => outcome === 'sent').length;
}

/** Notifications on the phone or desktop, with the app closed. */
export class WebPushChannel implements NotificationChannel {
  readonly name = 'push';
  constructor(
    private readonly sender: PushSender | null,
    private readonly store: SubscriptionStore
  ) {}

  accepts({ notification }: Delivery): boolean {
    // Only the student app can receive these.
    return this.sender !== null && (notification.app ?? 'student') === 'student' && PUSH_KINDS.has(notification.kind);
  }

  async send({ notification, recipient }: Delivery): Promise<void> {
    if (!this.sender) return;
    await deliverPush(this.sender, this.store, recipient.id, {
      title: notification.title,
      body: notification.body ?? '',
      href: notification.href || '/home',
      tag: String(notification._id),
    });
  }
}
