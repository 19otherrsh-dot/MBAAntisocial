import type { INotification } from '../models/Notification';
import type { CalendarEvent } from '../calendar';

/**
 * Delivery channels for a notification that has already been recorded.
 *
 * `notify()` decides *whether* and *what*; each channel decides only *how* it
 * delivers. Adding one (SMS, say) is a new class appended to `CHANNELS` in
 * `channels.ts`, with no change to `notify()` or its callers.
 */
export interface Recipient {
  id: string;
  name: string;
  email: string;
  prefs: { email: boolean };
}

export interface Delivery {
  notification: Pick<INotification, 'kind' | 'title' | 'body' | 'href' | 'app'> & { _id: unknown };
  recipient: Recipient;
  /** A calendar event to offer alongside, where the channel can carry one. */
  calendar?: CalendarEvent;
}

export interface NotificationChannel {
  readonly name: string;
  /** Whether this channel carries this delivery at all. */
  accepts(delivery: Delivery): boolean;
  send(delivery: Delivery): Promise<void>;
}
