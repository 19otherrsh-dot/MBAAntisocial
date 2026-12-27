'use client';

import Link from 'next/link';
import { ArrowRight, HeartHandshake, Target, Users } from 'lucide-react';
import { useApiQuery } from '@campus/ui/client/hooks';
import { useMe } from '@/lib/client/me';
import { cn, describeDeadline, pluralise } from '@campus/core/utils';
import { ROUND_TYPE_META } from '@campus/core/constants';
import styles from '@/app/(app)/app.module.css';

/** On someone's first days an empty panel is one more thing to read past, so it waits until it has something. */
interface Quiet {
  quiet?: boolean;
}

interface PipelineRound {
  _id: string;
  type: keyof typeof ROUND_TYPE_META;
  label: string;
  scheduledAt: string | null;
  outcome: string;
}

interface PipelineRow {
  _id: string;
  company: string;
  role: string;
  stage: string;
  rounds: PipelineRound[];
  intelAvailable: number;
}

/**
 * The next placement round, and whether the campus already knows anything about
 * that company. This is the panel that ties the modules together: a round on
 * Thursday is a reason to book a mock and to read the intel, both one tap away.
 */
export function PipelinePanel({ quiet }: Quiet) {
  const { data, loading } = useApiQuery<{ applications: PipelineRow[] }>('/api/applications', {
    stage: 'open',
  });

  const upcoming = ((data?.applications ?? []) as PipelineRow[])
    .flatMap((application) =>
      application.rounds
        .filter((round) => round.outcome === 'pending' && round.scheduledAt)
        .map((round) => ({ application, round }))
    )
    .sort(
      (a, b) =>
        new Date(a.round.scheduledAt!).getTime() - new Date(b.round.scheduledAt!).getTime()
    )
    .slice(0, 3);
  if (quiet && upcoming.length === 0) return null;

  return (
    <section className={styles.panel}>
      <div className={styles.panelHead}>
        <h3 className={styles.panelTitle}>
          <Target size={16} style={{ color: 'var(--violet)' }} />
          Next rounds
        </h3>
        <Link href="/pipeline" className={styles.panelLink}>
          Pipeline <ArrowRight size={12} />
        </Link>
      </div>

      <div className={styles.panelBody}>
        {loading ? (
          <div className="skeleton" style={{ height: 46, margin: 'var(--s-2)' }} />
        ) : upcoming.length === 0 ? (
          <p className={styles.miniEmpty}>
            Nothing scheduled. Track the companies you are chasing and every round you log pulls
            up what your campus was already asked there.
          </p>
        ) : (
          upcoming.map(({ application, round }) => {
            const deadline = describeDeadline(round.scheduledAt);
            const meta = ROUND_TYPE_META[round.type];

            return (
              <Link key={round._id} href="/pipeline" className={styles.miniRow}>
                <div className="grow" style={{ minWidth: 0 }}>
                  <div className={cn(styles.miniTitle, 'truncate')}>
                    {round.label || meta.label} · {application.company}
                  </div>
                  <div className={styles.miniMeta}>
                    {deadline.text}
                    {application.intelAvailable > 0 &&
                      ` · ${application.intelAvailable} logged from your campus`}
                  </div>
                </div>
              </Link>
            );
          })
        )}
      </div>
    </section>
  );
}

/* ───────────────────────── Impact ───────────────────────── */

interface Impact {
  peopleHelped: number;
  questionsLogged: number;
  questionUpvotes: number;
  resourcesShared: number;
  resourceUpvotes: number;
  resourceDownloads: number;
  sessionsHosted: number;
  answersMarkedUseful: number;
}

/**
 * Karma, translated back into what it stands for. "Karma 340" is a number;
 * "you have helped 9 people" is the reason to write a debrief at midnight.
 */
export function ImpactPanel({ quiet }: Quiet) {
  const { data } = useApiQuery<Impact>('/api/me/impact');
  if (!data) return null;

  const cells = [
    { value: data.questionUpvotes, label: data.questionUpvotes === 1 ? 'time your interview intel helped someone prep' : 'times your interview intel helped someone prep', show: data.questionsLogged > 0 },
    { value: data.sessionsHosted, label: data.sessionsHosted === 1 ? 'mock you hosted' : 'mocks you hosted', show: data.sessionsHosted > 0 },
    { value: data.resourceDownloads, label: 'downloads of notes you shared', show: data.resourcesShared > 0 },
    { value: data.answersMarkedUseful, label: 'feed answers marked useful', show: data.answersMarkedUseful > 0 },
  ].filter((cell) => cell.show);

  const nothingYet = cells.length === 0;
  if (quiet && nothingYet) return null;
  const uses = data.questionUpvotes + data.resourceDownloads + data.answersMarkedUseful + data.sessionsHosted;

  return (
    <section className={styles.panel}>
      <div className={styles.panelHead}>
        <h3 className={styles.panelTitle}>
          <HeartHandshake size={16} style={{ color: 'var(--teal)' }} />
          Your impact
        </h3>
      </div>
      {nothingYet ? (
        <p className={styles.miniEmpty}>
          Log one question after your next round and it starts preparing someone two seasons from
          now. <Link href="/intel" style={{ textDecoration: 'underline' }}>See the bank</Link>
        </p>
      ) : (
        <>
          <p className={styles.impactLead}>
            {cells.length === 1 && cells[0].value > 0 ? (
              <>
                <em>{cells[0].value}</em> {cells[0].label}.
              </>
            ) : data.peopleHelped > 0 ? (
              <>
                You have helped <em>{pluralise(data.peopleHelped, 'person', 'people')}</em> on your
                campus.
              </>
            ) : uses > 0 ? (
              <>
                What you shared has been used <em>{pluralise(uses, 'time')}</em>.
              </>
            ) : (
              <>Your contributions are in. The first thanks usually takes a week.</>
            )}
          </p>
          {cells.length > 1 && <div className={styles.impactGrid}>
            {cells.map((cell) => (
              <div key={cell.label} className={styles.impactCell}>
                <div className={styles.impactValue}>{cell.value}</div>
                <div className={styles.impactLabel}>{cell.label}</div>
              </div>
            ))}
          </div>}
        </>
      )}
    </section>
  );
}

/* ───────────────────────── Campus pulse ───────────────────────── */

interface Pulse {
  season: string;
  questions: number;
  questionsThisWeek: number;
  mocks: number;
  resources: number;
  contributors: number;
  goal: { target: number; previous: number; fraction: number; complete: boolean };
}

/**
 * One bar the whole batch pushes together. The leaderboard ranks people
 * against each other and is opt-in for that reason; this ranks nobody.
 */
export function CampusPulsePanel() {
  const { me } = useMe();
  const { data } = useApiQuery<Pulse>('/api/campus/pulse');
  if (!data || !me) return null;

  const remaining = data.goal.target - data.questions;

  return (
    <section className={styles.panel}>
      <div className={styles.panelHead}>
        <h3 className={styles.panelTitle}>
          <Users size={16} style={{ color: 'var(--violet)' }} />
          {me.campus} · {data.season}
        </h3>
        <Link href="/intel" className={styles.panelLink}>
          Intel <ArrowRight size={12} />
        </Link>
      </div>
      <div className={styles.pulseBody}>
        <div className={styles.pulseGoal}>
          <span className={styles.pulseGoalText}>
            {data.goal.complete
              ? 'Every milestone passed. Legendary batch.'
              : `Season goal: ${data.goal.target} interview questions`}
          </span>
          <span className={styles.pulseGoalCount}>
            {data.questions}/{data.goal.target}
          </span>
        </div>
        <div
          className={styles.pulseTrack}
          role="progressbar"
          aria-label="Campus question goal"
          aria-valuemin={data.goal.previous}
          aria-valuemax={data.goal.target}
          aria-valuenow={data.questions}
        >
          <div className={styles.pulseFill} style={{ width: `${Math.max(4, data.goal.fraction * 100)}%` }} />
        </div>
        <div className={styles.pulseStats}>
          <div className={styles.pulseStat}>
            <strong>{data.mocks}</strong>
            mocks run
          </div>
          <div className={styles.pulseStat}>
            <strong>{data.resources}</strong>
            notes shared
          </div>
          <div className={styles.pulseStat}>
            <strong>{data.contributors}</strong>
            contributors
          </div>
        </div>
        <p className={styles.pulseNote}>
          {data.goal.complete
            ? 'The bank is deeper than any batch before it. Keep it fresh.'
            : data.questionsThisWeek > 0
              ? `${pluralise(data.questionsThisWeek, 'question')} logged this week. ${remaining} more and the campus hits ${data.goal.target}.`
              : `${remaining} more and the campus hits ${data.goal.target}. Every debrief counts for everyone.`}
        </p>
      </div>
    </section>
  );
}
