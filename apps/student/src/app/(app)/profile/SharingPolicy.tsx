import Link from 'next/link';
import { ShieldCheck, Star } from 'lucide-react';
import ButtonLink from '@campus/ui/ButtonLink';
import { Banner } from '@campus/ui/Display';
import { formatDate } from '@campus/core/utils';
import styles from '../app.module.css';

export default function SharingPolicy({ acceptedAt }: { acceptedAt: string | null }) {
  return (
    <section className={styles.settingsGroup}>
      <div>
        <h3 className={styles.settingsTitle}>Sharing policy</h3>
        <p className={styles.settingsHint}>Required once before you can upload to the resource library.</p>
      </div>
      {acceptedAt ? (
        <Banner variant="success" icon={<ShieldCheck size={16} />}>
          Accepted on {formatDate(acceptedAt)}.{' '}
          <Link href="/legal/honor-code" style={{ textDecoration: 'underline' }}>Read it again</Link>
        </Banner>
      ) : (
        <Banner variant="warning" icon={<Star size={16} />} action={<ButtonLink href="/legal/honor-code" size="sm" variant="soft">Read and accept</ButtonLink>}>
          Not accepted yet — uploads are blocked until you do.
        </Banner>
      )}
    </section>
  );
}
