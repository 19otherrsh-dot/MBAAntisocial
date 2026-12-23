import type { Metadata } from 'next';
import { ROLE_META } from '@campus/core/constants';
import { brandForMember } from '@campus/core/branding/resolve';
import { currentViewer } from '@campus/core/membership/viewer';
import BrandStyle from '@campus/ui/BrandStyle';
import College from '@campus/ui/College';
import { Chip } from '@campus/ui/Display';
import Notice from '@campus/ui/Notice';
import { LogoMark, Wordmark } from '@/components/Logo';
import Points from '@/components/Points';
import SignOutButton, { SessionEnded } from '@/components/SignOut';
import styles from '../alumni.module.css';

export const metadata: Metadata = { title: 'Home' };

export default async function Home() {
  const viewer = await currentViewer();
  if (viewer.status === 'signed-out') return <SessionEnded />;
  if (viewer.status === 'no-college') {
    return (
      <Notice
        logo={<LogoMark size={40} />}
        title="Nothing here for you yet"
        body="This is for alumni and staff of colleges that have opened it. If your college has, ask it for an invitation."
      >
        <SignOutButton />
      </Notice>
    );
  }

  const { actor, colleges } = viewer;
  const brand = await brandForMember(actor.id, actor.membershipId);
  return (
    <>
      <BrandStyle css={brand?.css} />
      <header className={styles.header}>
        <Wordmark />
        <div className={styles.headerEnd}>
          <College brand={brand} colleges={colleges} />
          <SignOutButton />
        </div>
      </header>
      <main className={styles.main}>
        <div className={styles.greeting}>
          <h1>Welcome back, {actor.name.split(' ')[0]}</h1>
          <div className="row gap-2 wrap">
            <span className="muted">{actor.campusName}</span>
            <Chip>{ROLE_META[actor.role].label}</Chip>
            {actor.role === 'alumni' && <Chip outline>{actor.batch}</Chip>}
          </div>
        </div>
        <p className="muted">Your account is ready. These open here next:</p>
        <Points />
      </main>
    </>
  );
}
