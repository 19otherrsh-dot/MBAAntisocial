import { env } from '@/lib/env';

export interface PushTarget {
  endpoint: string;
  p256dh: string;
  auth: string;
}

/** `gone` means the browser dropped the subscription, so it should be forgotten. */
export type PushOutcome = 'sent' | 'gone' | 'failed';

/** Delivers one encrypted message to one device. */
export interface PushSender {
  send(target: PushTarget, payload: string): Promise<PushOutcome>;
}

/** The standard Web Push protocol, signed with this deployment's VAPID keys. */
export class VapidPushSender implements PushSender {
  constructor(private readonly vapid: { subject: string; publicKey: string; privateKey: string }) {}

  async send(target: PushTarget, payload: string): Promise<PushOutcome> {
    const { sendNotification } = await import('web-push');
    try {
      await sendNotification(
        { endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } },
        payload,
        // Half a day: a reminder that arrives after the session is noise.
        { vapidDetails: this.vapid, TTL: 12 * 3600, urgency: 'high', timeout: 5000 }
      );
      return 'sent';
    } catch (error) {
      const status = (error as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) return 'gone';
      // The address is a capability, so it is not logged.
      console.error('[push] delivery failed:', status ?? (error as Error).message);
      return 'failed';
    }
  }
}

export function configuredPushSender(): PushSender | null {
  if (!env.pushConfigured) return null;
  return new VapidPushSender({
    subject: env.VAPID_SUBJECT,
    publicKey: env.VAPID_PUBLIC_KEY!,
    privateKey: env.VAPID_PRIVATE_KEY!,
  });
}
