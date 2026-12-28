'use client';

import LoadProblem from '@campus/ui/LoadProblem';
import { Stat } from '@campus/ui/Display';
import { useApiQuery } from '@campus/ui/client/hooks';
import styles from '../app.module.css';

/**
 * Campus health as a placement cell would read it.
 *
 * Grouped by the question each block answers rather than by which collection
 * the number came from — engagement, preparation, contribution, outcomes.
 */
interface CampusStats {
  engagement: { totalUsers: number; activeUsers: number; activeShare: number };
  preparation: {
    completedSessions: number;
    /** Null, here and below, when only a handful: enough to work out who. */
    noShowSessions: number | null;
    openSlots: number;
    studentsWithSession: number | null;
    readinessShare: number | null;
  };
  contribution: {
    hostingMentors: number;
    totalMentors: number;
    mentorShare: number;
    totalResources: number;
    questionsLogged: number;
  };
  /** Null for moderators who are not institute staff. */
  outcomes: { trackedApplications: number; offers: number | null } | null;
}

export default function Figures() {
  const { data, error } = useApiQuery<CampusStats>('/api/admin/stats');
  if (error) return <LoadProblem error={error} />;
  if (!data) return <div className="skeleton" style={{ height: 240 }} />;
  return (
    <>
      <section className={styles.section}>
        <h3 className={styles.sectionHead}>Batch readiness</h3>
        <div className={styles.statStrip}>
          <Stat
            value={data.preparation.readinessShare === null ? 'Under 5' : `${data.preparation.readinessShare}%`}
            label="Juniors mock-ready"
            meta={data.preparation.studentsWithSession === null ? 'people have sat one' : `${data.preparation.studentsWithSession} have sat at least one`}
            tone={(data.preparation.readinessShare ?? 0) >= 50 ? 'teal' : 'amber'}
          />
          <Stat
            value={data.preparation.completedSessions}
            label="Sessions completed"
            meta={`${data.preparation.noShowSessions ?? 'under 5'} no-shows`}
          />
          <Stat
            value={data.preparation.openSlots}
            label="Slots open now"
            meta="Bookable this minute"
            tone={data.preparation.openSlots === 0 ? 'rose' : undefined}
          />
        </div>
      </section>

      <section className={styles.section}>
        <h3 className={styles.sectionHead}>Senior participation</h3>
        <div className={styles.statStrip}>
          <Stat
            value={`${data.contribution.mentorShare}%`}
            label="Seniors hosting"
            meta={`${data.contribution.hostingMentors} of ${data.contribution.totalMentors}`}
            tone={data.contribution.mentorShare >= 30 ? 'teal' : 'amber'}
          />
          <Stat
            value={data.contribution.totalResources}
            label="Resources shared"
            meta="Notes and past papers"
          />
          <Stat
            value={data.contribution.questionsLogged}
            label="Interview questions"
            meta="Logged by people who sat the round"
            tone="violet"
          />
        </div>
      </section>

      <section className={styles.section}>
        <h3 className={styles.sectionHead}>Engagement and outcomes</h3>
        <div className={styles.statStrip}>
          <Stat
            value={`${data.engagement.activeShare}%`}
            label="Active this month"
            meta={`${data.engagement.activeUsers} of ${data.engagement.totalUsers}`}
          />
          {data.outcomes && (
            <>
              <Stat
                value={data.outcomes.trackedApplications}
                label="Processes tracked"
                meta="Across the batch"
              />
              <Stat
                value={data.outcomes.offers ?? 'Under 5'}
                label="Offers recorded"
                meta="Self-reported by students"
                tone={data.outcomes.offers !== 0 ? 'teal' : undefined}
              />
            </>
          )}
        </div>
      </section>
    </>
  );
}
