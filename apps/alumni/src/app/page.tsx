import Link from 'next/link';
import Button from '@campus/ui/Button';
import { Wordmark } from '@/components/Logo';
import Points from '@/components/Points';
import styles from './alumni.module.css';

export default function Landing() {
  return (
    <>
      <header className={styles.header}>
        <Wordmark />
        <Link href="/login">
          <Button variant="secondary">Sign in</Button>
        </Link>
      </header>
      <main className={styles.main}>
        <section className={styles.hero}>
          <h1>You graduated. You did not leave.</h1>
          <p>Your batch, your college, and the students who came after you, in one place your college runs.</p>
          <Link href="/login">
            <Button size="lg">Sign in</Button>
          </Link>
          <p className="dim" style={{ fontSize: 'var(--t-sm)' }}>
            New here? Your college sends you an invitation by email.
          </p>
        </section>
        <Points />
      </main>
    </>
  );
}
