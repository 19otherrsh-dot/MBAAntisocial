'use client';

import Link from 'next/link';
import { canSee, NAV_GROUPS, type NavItem } from '@/components/layout/navigation';
import { useViewer } from '@/components/layout/viewer';
import { useMe } from '@/lib/client/me';
import styles from '@/app/(app)/app.module.css';
import FirstSteps, { useFirstSteps } from './FirstSteps';
import { greetFully } from './greeting';
import { CampusPulsePanel } from './Panels';
import Waiting from './Waiting';

/** What staff come for: the season, and whatever their role looks after. */
const TOOLS: NavItem[] = NAV_GROUPS.flatMap(({ key, items }) => (key === 'institute' ? items : items.filter(({ href }) => href === '/season')));

/** The page staff land on. They run the place rather than study there, so it holds their work and not a student's. */
export default function StaffToday() {
  const { me } = useMe();
  const viewer = useViewer();
  const { steps, hide } = useFirstSteps();
  const tools = TOOLS.filter((item) => canSee(item, viewer));
  return (
    <>
      <div>
        <h2 className={styles.greeting}>{greetFully(me?.name)}</h2>
        <p className={styles.pageSubtitle}>{steps?.length ? `${me?.campus} is new here. These come first.` : `What is going on at ${me?.campus ?? 'your college'}.`}</p>
      </div>
      <Waiting />
      <FirstSteps title="Set up your college" steps={steps} hide={hide} />
      <nav className={styles.toolGrid} aria-label="Your tools">
        {tools.map(({ href, label, hint, icon: Icon }) => (
          <Link key={href} href={href} className={styles.toolCard}>
            <Icon size={20} aria-hidden />
            <span>
              <strong>{label}</strong>
              <span>{hint}</span>
            </span>
          </Link>
        ))}
      </nav>
      <CampusPulsePanel />
    </>
  );
}
