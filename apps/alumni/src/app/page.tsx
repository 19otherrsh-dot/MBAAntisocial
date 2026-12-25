import Link from 'next/link';
import ButtonLink from '@campus/ui/ButtonLink';
import { Wordmark } from '@/components/Logo';
import Points from '@/components/Points';
import styles from './alumni.module.css';

export default function Landing() {
  return (
    <>
      <header className={styles.header}>
        <Wordmark />
        <ButtonLink href="/login" variant="secondary">Sign in</ButtonLink>
      </header>
      <main className={styles.main}>
        <section className={styles.hero}>
          <h1>You graduated. You did not leave.</h1>
          <p>Your batch, your college, and the students who came after you, in one place your college runs.</p>
          <ButtonLink href="/login" size="lg">Sign in</ButtonLink>
          <p className="dim" style={{ fontSize: 'var(--t-sm)' }}>
            New here? Use the link or QR code your college shared, or the one it emailed you.
          </p>
        </section>
        <Points />
        <footer className="row gap-4 dim" style={{ fontSize: 'var(--t-sm)' }}>
          <Link href="/legal/privacy">Privacy</Link>
          <Link href="/legal/terms">Terms</Link>
        </footer>
      </main>
    </>
  );
}
