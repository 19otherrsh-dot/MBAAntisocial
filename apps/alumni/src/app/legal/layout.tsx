import Link from 'next/link';
import { APPS } from '@campus/core/apps';
import { Wordmark } from '@/components/Logo';
import styles from './legal.module.css';

/** Outside the app, so they can be read before agreeing to them. */
export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className={styles.header}>
        <Link href="/" aria-label={`${APPS.alumni.name}, home`}><Wordmark /></Link>
        <nav className={styles.links} aria-label="Legal">
          <Link href="/legal/terms">Terms</Link>
          <Link href="/legal/privacy">Privacy</Link>
        </nav>
      </header>
      <main className={styles.prose}>{children}</main>
    </>
  );
}
