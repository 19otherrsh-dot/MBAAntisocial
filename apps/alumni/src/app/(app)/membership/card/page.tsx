import type { Metadata } from 'next';
import QRCode from 'qrcode';
import { myMembership } from '@campus/core/dues/service';
import { formatDate } from '@campus/core/utils';
import KeepOffline from '@/components/KeepOffline';
import styles from '@/components/events/events.module.css';
import { orNotFound, pageMember } from '@/lib/page-member';
import { notFound } from 'next/navigation';
import appStyles from '../../app.module.css';

export const metadata: Metadata = { title: 'Your card' };

export default async function CardPage() {
  const { member, name, college, batch } = await orNotFound(myMembership(await pageMember()));
  if (!member) notFound();
  const code = await QRCode.toString(member.cardUrl, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' });
  return (
    <div className={appStyles.stack}>
      <section className={styles.memberCard} aria-label="Membership card">
        <p className={appStyles.hint}>{college}</p>
        <h1 className={appStyles.section}>{name}</h1>
        {batch && <p className={appStyles.hint}>{batch}</p>}
        <div role="img" aria-label="QR code to check this card" dangerouslySetInnerHTML={{ __html: code }} />
        <p>Member {member.number}</p>
        <p className={appStyles.hint}>{member.lifetime ? 'Member for life' : `${member.current ? 'Valid until' : 'Ended'} ${formatDate(member.endsAt!)}`}</p>
      </section>
      <div style={{ maxWidth: 380, margin: '0 auto' }}><KeepOffline ready="Saved on this phone. It opens without a signal." /></div>
    </div>
  );
}
