import Campaign, { MailDelivery, MailSuppression, type IMailDelivery } from '@campus/core/models/Campaign';

/** What the email provider tells us afterwards. A new kind of news is a new entry. */
interface Consequence {
  status: IMailDelivery['status'];
  /** Whether it is about the mailbox itself, and so true for every college. */
  everywhere: boolean;
}
const CONSEQUENCES: Record<string, Consequence> = {
  'email.bounced': { status: 'bounced', everywhere: true },
  'email.complained': { status: 'complained', everywhere: false },
};

export interface MailEvent {
  type: string;
  data: { email_id?: string; to?: string[]; bounce?: { type?: string } };
}

/** Marks what happened and stops writing there. Told twice, it changes nothing the second time. */
export async function recordMailEvent(event: MailEvent): Promise<void> {
  const consequence = CONSEQUENCES[event.type];
  // A full mailbox is a passing problem. Only a permanent failure means the address is wrong.
  if (!consequence || (event.type === 'email.bounced' && event.data.bounce?.type?.toLowerCase() !== 'permanent')) return;
  const { status, everywhere } = consequence;

  const delivery = event.data.email_id
    ? await MailDelivery.findOneAndUpdate({ providerId: event.data.email_id, status: { $ne: status } }, { $set: { status } }).lean<IMailDelivery>()
    : null;
  if (delivery) await Campaign.updateOne({ _id: delivery.campaign }, { $inc: { [`counts.${status}`]: 1 } });

  // A bounced sign-in email says as much about the address as a bounced newsletter.
  const emails = delivery ? [delivery.email] : everywhere ? (event.data.to ?? []).map((email) => email.toLowerCase()) : [];
  const campus = everywhere ? '*' : delivery?.campus;
  if (campus) {
    await Promise.all(emails.map((email) =>
      MailSuppression.updateOne({ campus, email }, { $set: { reason: status as 'bounced' | 'complained' } }, { upsert: true })
    ));
  }
}
