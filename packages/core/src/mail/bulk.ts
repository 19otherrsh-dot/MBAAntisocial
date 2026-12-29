import { randomUUID } from 'node:crypto';
import { Resend } from 'resend';
import { toProvider, type OutgoingEmail } from '../email';
import { env } from '../env';

/** The provider refused or could not be reached. Nothing in the batch should be counted as sent. */
export class MailerDown extends Error {}

/** Sends many different emails at once. Callers depend on this, not on who delivers. */
export interface BulkMailer {
  /** Most messages one call may carry. */
  readonly size: number;
  /**
   * Hands over a batch. Returns the provider's id for each, in order, or null
   * for one it would not take. The same key never sends twice.
   */
  send(messages: readonly OutgoingEmail[], key: string): Promise<Array<string | null>>;
}

export class ResendBulkMailer implements BulkMailer {
  readonly size = 100;
  constructor(private readonly resend: Resend) {}

  async send(messages: readonly OutgoingEmail[], key: string) {
    const { data, error } = await this.resend.batch.send(messages.map(toProvider), { idempotencyKey: key });
    if (error || !data) throw new MailerDown(error?.message ?? 'The email provider did not answer.');
    return messages.map((_, index) => data.data[index]?.id ?? null);
  }
}

/** For a demo college. Everything goes as it would, and nothing leaves. */
export const PRETEND_MAILER: BulkMailer = {
  size: 100,
  send: async (messages) => messages.map(() => `demo-${randomUUID()}`),
};

/** Null when email is not set up: say so, rather than pretend to send. */
export const bulkMailer = (): BulkMailer | null => (env.RESEND_API_KEY ? new ResendBulkMailer(new Resend(env.RESEND_API_KEY)) : null);
