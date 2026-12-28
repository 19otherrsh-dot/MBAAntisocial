'use client';

import { Suspense } from 'react';
import CalendarCard from '@campus/ui/help/CalendarCard';
import HelpBadge from '@campus/ui/help/HelpBadge';
import PicturePick from '@campus/ui/PicturePick';
import BlockedPeople from '@campus/ui/security/BlockedPeople';
import SecuritySettings from '@campus/ui/security/SecuritySettings';
import YourData from '@campus/ui/security/YourData';
import { Chip, Stat } from '@campus/ui/Display';
import { ROLE_META, STAFF_ROLES } from '@campus/core/constants';
import { studiesLine } from '@campus/core/portals/studies';
import { leave } from '@/lib/client/leave';
import { useMe, type Me } from '@/lib/client/me';
import styles from '../app.module.css';
import AboutYou from './AboutYou';
import Badges from './Badges';
import { CountMyUsage, OnTheStandings, UseTheAi } from './Choices';
import Hosting from './Hosting';
import Notices from './Notices';
import SharingPolicy from './SharingPolicy';

export default function ProfilePage() {
  const { me } = useMe();
  if (!me) return <div className="skeleton" style={{ height: 420 }} />;
  // Keyed by the account, so that each form starts from it once and is not overwritten while someone types.
  return <Profile key={me.id} me={me} />;
}

/** Someone's own page. Staff run the place rather than study there, so theirs leaves out what is earned and aimed for. */
function Profile({ me }: { me: Me }) {
  const isStaff = STAFF_ROLES.includes(me.role);
  // An admin may host, and some do.
  const hosts = me.canMentor && (!isStaff || me.sessionsHosted > 0);
  return (
    <>
      <ProfileHead me={me} isStaff={isStaff} />
      {!isStaff && <Scores me={me} />}
      <AboutYou me={me} isStaff={isStaff} />
      {hosts && <Hosting me={me} />}
      {(!isStaff || hosts) && <Suspense><CalendarCard /></Suspense>}
      {!isStaff && <OnTheStandings me={me} />}
      <Notices me={me} isStaff={isStaff} />
      {me.analyticsAvailable && <CountMyUsage me={me} />}
      {me.aiAvailable && !isStaff && <UseTheAi me={me} />}
      {!isStaff && <Badges earned={me.badges} />}
      <SharingPolicy acceptedAt={me.honorCodeAcceptedAt} />
      <BlockedPeople />
      <SecuritySettings leave={(to) => leave(to, { sessionAlive: false })} />
      <YourData
        body="Download a copy of everything stored about you, or delete your account. Interview questions you logged stay in the campus bank without your name; everything else goes."
        whatGoes="Your tasks, pipeline, messages, posts, and uploads are deleted."
        onDeleted={() => leave('/?deleted=1', { sessionAlive: false })}
      />
    </>
  );
}

function ProfileHead({ me, isStaff }: { me: Me; isStaff: boolean }) {
  const { patch } = useMe();
  return (
    <section className={styles.profileHead}>
      <PicturePick stacked name={me.name} image={me.image} seed={me.id} onChange={(image) => patch({ image })} />
      <div className="grow" style={{ minWidth: 0 }}>
        <h2 className={styles.profileName}>{me.name}</h2>
        <p className={styles.profileSub}>
          {(isStaff ? [me.campus, ROLE_META[me.role].label] : [me.campus, studiesLine(me), me.batch, me.canMentor && 'Can host sessions']).filter(Boolean).join(' · ')}
        </p>
        {me.bio && <p className={styles.profileBio}>{me.bio}</p>}
        {!isStaff && <div style={{ marginTop: 'var(--s-2)' }}><HelpBadge help={me.help} words /></div>}
        {!isStaff && me.specializations.length > 0 && (
          <div className="row gap-2 wrap" style={{ marginTop: 'var(--s-3)' }}>
            {me.specializations.map((tag) => <Chip key={tag} outline>{tag}</Chip>)}
          </div>
        )}
      </div>
    </section>
  );
}

function Scores({ me }: { me: Me }) {
  return (
    <div className={styles.statStrip}>
      <Stat value={me.karma} label="Karma" meta="From helping others" tone="teal" />
      <Stat value={me.points} label="Points" meta="From your own work" tone="violet" />
      <Stat value={me.sessionsHosted} label="Hosted" meta={me.mentorRating ? `${me.mentorRating}/5 across ${me.mentorRatingCount}` : 'No ratings yet'} />
      <Stat value={me.sessionsAttended} label="Attended" meta={me.menteeRating ? `${me.menteeRating}/5 from hosts` : 'No ratings yet'} />
      <Stat value={me.longestStreak} label="Best streak" meta={`Now: ${me.streak}`} tone="amber" />
    </div>
  );
}
