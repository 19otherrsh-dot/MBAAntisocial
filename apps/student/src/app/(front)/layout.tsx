import Link from 'next/link';
import { APPS } from '@campus/core/apps';
import { EVERY_PORTAL } from '@campus/core/portals';
import ButtonLink from '@campus/ui/ButtonLink';
import { Wordmark } from '@/components/brand/Logo';
import styles from './landing.module.css';

/** The pages anyone can read: the front page, and one for each field. */
export default function FrontLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={styles.page}>
      <nav className={styles.nav} aria-label="Main">
        <Link href="/" aria-label={`${APPS.student.name} home`}><Wordmark size={26} /></Link>
        <div className={styles.navActions}>
          <Link href="/colleges" className={styles.navLink}>For colleges</Link>
          <ButtonLink href="/login" variant="ghost" size="sm">Sign in</ButtonLink>
          <ButtonLink href="/register" size="sm">Get started</ButtonLink>
        </div>
      </nav>
      <main>{children}</main>
      <footer className={styles.footer}>
        <div className={styles.footerInner}>
          <span>© {new Date().getFullYear()} {APPS.student.name}</span>
          <nav className={styles.footerLinks} aria-label="Fields">
            {EVERY_PORTAL.map(({ id, short }) => <Link key={id} href={`/for/${id}`}>{short}</Link>)}
          </nav>
          <nav className={styles.footerLinks} aria-label="Policies">
            <Link href="/colleges">For colleges</Link>
            <Link href="/legal/honor-code">Sharing policy</Link>
            <Link href="/legal/privacy">Privacy</Link>
            <Link href="/legal/terms">Terms</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
