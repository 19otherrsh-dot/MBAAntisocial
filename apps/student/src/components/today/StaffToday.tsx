'use client';

import Link from 'next/link';
import { Flag, GraduationCap } from 'lucide-react';
import ButtonLink from '@campus/ui/ButtonLink';
import LoadProblem from '@campus/ui/LoadProblem';
import { useApiQuery } from '@campus/ui/client/hooks';
import { pluralise } from '@campus/core/utils';
import { canSee, NAV_GROUPS, type NavItem } from '@/components/layout/navigation';
import { useViewer } from '@/components/layout/viewer';
import { Row, Rows } from '@/components/rows/Rows';
import { useMe } from '@/lib/client/me';
import styles from '@/app/(app)/app.module.css';
import FirstSteps, { useFirstSteps } from './FirstSteps';
import { greetFully } from './greeting';
import { CampusPulsePanel } from './Panels';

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

/** What nobody else can do for them. Nothing waiting, and it is not there. */
function Waiting() {
  const { data, error } = useApiQuery<{ reports: number; alumni: number }>('/api/campus/waiting');
  if (!data) return <LoadProblem error={error} />;
  if (data.reports + data.alumni === 0) return null;
  return (
    <section className={styles.section} aria-label="Waiting for you">
      <h3 className={styles.sectionHead}>Waiting for you</h3>
      <Rows>
        {data.reports > 0 && (
          <Row lead={<Flag size={18} />} title={`${pluralise(data.reports, 'thing')} people reported`} meta="Hide it, or leave it as it is" aside={<ButtonLink size="sm" href="/moderation">Decide</ButtonLink>} />
        )}
        {data.alumni > 0 && (
          <Row lead={<GraduationCap size={18} />} title={`${pluralise(data.alumni, 'person says', 'people say')} they graduated from here`} meta="Until you confirm it, they cannot post referrals" aside={<ButtonLink size="sm" variant="secondary" href="/admin?who=unconfirmed">Check</ButtonLink>} />
        )}
      </Rows>
    </section>
  );
}
