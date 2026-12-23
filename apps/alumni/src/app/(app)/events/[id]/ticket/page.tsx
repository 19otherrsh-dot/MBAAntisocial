import type { Metadata } from 'next';
import Link from 'next/link';
import QRCode from 'qrcode';
import { readTickets } from '@campus/core/events/read';
import { whenThere } from '@campus/core/events/when';
import KeepOffline from '@/components/KeepOffline';
import styles from '@/components/events/events.module.css';
import { orNotFound, pageMember } from '@/lib/page-member';
import appStyles from '../../../app.module.css';

export const metadata: Metadata = { title: 'Your ticket' };

/** Made whole on the server, so the copy a phone keeps is complete and opens with no signal. */
export default async function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const event = await orNotFound(readTickets(await pageMember(), id));
  const codes = await Promise.all(event.people.map((person) => QRCode.toString(person.code, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' })));
  return (
    <div className={appStyles.stack} style={{ maxWidth: 420, margin: '0 auto' }}>
      <div>
        <h1 className={appStyles.section}>{event.title}</h1>
        <p className={appStyles.hint}>{whenThere(event)}</p>
        <p className={appStyles.hint}>{[event.venue, event.city].filter(Boolean).join(', ')}</p>
      </div>
      <KeepOffline ready="Saved on this phone. It opens without a signal." />
      {event.people.map((person, index) => (
        <section key={person.id} className={styles.ticket} aria-label={`Ticket for ${person.name}`}>
          <strong>{person.name}</strong>
          <span className={appStyles.hint}>{person.type}</span>
          <div role="img" aria-label={`QR code for ${person.name}`} dangerouslySetInnerHTML={{ __html: codes[index] }} />
        </section>
      ))}
      <p className={appStyles.hint}>Turn your screen brightness up at the door. If the code will not scan, give your name.</p>
      <Link href={`/events/${id}`} className={appStyles.postLink}>Back to the event</Link>
    </div>
  );
}
