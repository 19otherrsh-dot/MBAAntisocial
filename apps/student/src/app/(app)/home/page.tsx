'use client';

import Link from 'next/link';
import { ArrowRight, CalendarClock, CheckCircle2, ListChecks, Sparkles, Swords, TriangleAlert } from 'lucide-react';
import LoadProblem from '@campus/ui/LoadProblem';
import { useApiQuery, useNow } from '@campus/ui/client/hooks';
import { isLaterRepeat } from '@/lib/tasks/repeats';
import { useMe } from '@/lib/client/me';
import SeasonPanel from '@/components/season/SeasonPanel';
import type { SeasonOverview } from '@/components/season/types';
import FirstSteps, { useFirstSteps } from '@/components/today/FirstSteps';
import GameCard from '@/components/today/GameCard';
import { greet } from '@/components/today/greeting';
import { CampusPulsePanel, ImpactPanel, PipelinePanel } from '@/components/today/Panels';
import StaffToday from '@/components/today/StaffToday';
import Waiting from '@/components/today/Waiting';
import { useViewer } from '@/components/layout/viewer';
import { Chip, Stat, Banner, Avatar } from '@campus/ui/Display';
import ButtonLink from '@campus/ui/ButtonLink';
import {
  cn,
  describeDeadline,
  formatDateTime,
  formatDayLabel,
  pluralise,
} from '@campus/core/utils';
import { SESSION_TYPE_META, STAFF_ROLES, type SessionType } from '@campus/core/constants';
import styles from '../app.module.css';

interface TaskRow {
  _id: string;
  title: string;
  course: string;
  type: string;
  status: string;
  dueAt?: string;
  /** Set on a day's instance of a recurring habit. */
  recurrenceParent?: string;
}

interface TaskResponse {
  tasks: TaskRow[];
  summary: { pending: number; completed: number; overdue: number; dueToday: number };
}

interface SlotRow {
  _id: string;
  startAt: string;
  endAt: string;
  sessionType: SessionType;
  status: string;
  mentor: { _id: string; name: string; image?: string };
}

interface CompRow {
  _id: string;
  title: string;
  host: string;
  registrationDeadline: string;
  isSaved: boolean;
}

export default function HomePage() {
  const { me } = useMe();
  return me && STAFF_ROLES.includes(me.role) ? <StaffToday /> : <StudentToday />;
}

function StudentToday() {
  const { me } = useMe();
  const { canModerate } = useViewer();
  const now = useNow();

  const tasks = useApiQuery<TaskResponse>('/api/tasks', { includeCompleted: 'false' });
  const bookings = useApiQuery<{ slots: SlotRow[] }>('/api/sessions', { view: 'bookings', limit: 5 });
  const comps = useApiQuery<{ comps: CompRow[] }>('/api/comps', { saved: 'true' });

  // In season, the day's plan takes the place of the plain list of rounds: it
  // starts with those same rounds.
  const season = useApiQuery<SeasonOverview>('/api/season');
  const inSeason = season.data !== null && season.data.phase.state !== 'off';

  const upcoming = (bookings.data?.slots ?? [])
    .filter((slot) => slot.status === 'booked' && new Date(slot.startAt).getTime() > now)
    .slice(0, 3);

  const nextTasks = (tasks.data?.tasks ?? [])
    .filter((task) => task.status !== 'completed' && !isLaterRepeat(task, new Date(now)))
    .slice(0, 5);

  const summary = tasks.data?.summary;

  const { steps, hide } = useFirstSteps();
  // Known to be on their first days, so what is empty stays out of the way.
  const fresh = Boolean(steps?.length);

  const savedComps = (comps.data?.comps ?? [])
    .filter((comp) => new Date(comp.registrationDeadline).getTime() > now)
    .slice(0, 3);

  return (
    <>
      <div>
        <h2 className={styles.greeting}>
          {greet(me?.name)}
        </h2>
        <p className={styles.pageSubtitle}>
          {fresh && !summary?.pending
            ? 'Good to have you. Any one of these is a good way in.'
            : summary
            ? summary.overdue > 0
              ? `${pluralise(summary.overdue, 'thing')} overdue. Start there.`
              : summary.dueToday > 0
                ? `${pluralise(summary.dueToday, 'task')} due today.`
                : summary.pending > 0
                  ? `${pluralise(summary.pending, 'open task')}, nothing on fire.`
                  : 'Nothing pending. Genuinely.'
            : 'Loading your day…'}
        </p>
      </div>

      {/* Some students moderate, and nobody else tells them that something waits. */}
      {canModerate && <Waiting />}
      <FirstSteps title="Start here" steps={steps} hide={hide} />
      <GameCard />

      {fresh ? null : !me ? (
        <div className={cn('skeleton', styles.statStripSkeleton)} />
      ) : (
        <div className={styles.statStrip}>
          <Stat value={me.karma} label="Karma" meta="For helping others" tone="teal" />
          <Stat value={me.points} label="Points" meta="For your own work" tone="violet" />
          <Stat
            value={me.streak}
            label="Day streak"
            meta={me.longestStreak > me.streak ? `Best: ${me.longestStreak}` : 'Personal best'}
            tone="amber"
          />
          <Stat
            value={me.sessionsHosted + me.sessionsAttended}
            label="Sessions"
            meta={`${me.sessionsHosted} hosted · ${me.sessionsAttended} attended`}
          />
        </div>
      )}

      <div className={styles.homeColumns}>
        <div className="stack gap-5">
          {(!fresh || nextTasks.length > 0) && <section className={styles.panel}>
            <div className={styles.panelHead}>
              <h3 className={styles.panelTitle}>
                <ListChecks size={16} style={{ color: 'var(--teal)' }} />
                Next up
              </h3>
              <Link href="/tasks" className={styles.panelLink}>
                All tasks <ArrowRight size={12} />
              </Link>
            </div>

            <div className={styles.panelBody}>
              {tasks.loading ? (
                <div className="stack gap-2" style={{ padding: 'var(--s-2)' }}>
                  {[0, 1, 2].map((i) => (
                    <div key={i} className="skeleton" style={{ height: 46 }} />
                  ))}
                </div>
              ) : nextTasks.length === 0 ? (
                <p className={styles.miniEmpty}>
                  Nothing pending. Add what is actually due this week so future you does not
                  find out the hard way.
                </p>
              ) : (
                nextTasks.map((task) => {
                  const deadline = describeDeadline(task.dueAt);
                  return (
                    <Link key={task._id} href="/tasks" className={styles.miniRow}>
                      {deadline.urgency === 'overdue' ? (
                        <TriangleAlert size={15} style={{ color: 'var(--danger)', flexShrink: 0 }} />
                      ) : (
                        <CheckCircle2 size={15} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
                      )}
                      <div className="grow" style={{ minWidth: 0 }}>
                        <div className={cn(styles.miniTitle, 'truncate')}>{task.title}</div>
                        <div className={styles.miniMeta}>
                          {task.course ? `${task.course} · ` : ''}
                          {deadline.text}
                        </div>
                      </div>
                    </Link>
                  );
                })
              )}
            </div>
          </section>}

          {(!fresh || upcoming.length > 0) && <section className={styles.panel}>
            <div className={styles.panelHead}>
              <h3 className={styles.panelTitle}>
                <CalendarClock size={16} style={{ color: 'var(--violet)' }} />
                Your sessions
              </h3>
              <Link href="/sessions" className={styles.panelLink}>
                Find a slot <ArrowRight size={12} />
              </Link>
            </div>

            <div className={styles.panelBody}>
              {bookings.loading ? (
                <div className="stack gap-2" style={{ padding: 'var(--s-2)' }}>
                  {[0, 1].map((i) => (
                    <div key={i} className="skeleton" style={{ height: 46 }} />
                  ))}
                </div>
              ) : upcoming.length === 0 ? (
                <div className={styles.miniEmpty}>
                  <p style={{ marginBottom: 'var(--s-3)' }}>
                    No sessions booked. An hour with a senior now is cheaper than a bad interview later.
                  </p>
                  <ButtonLink href="/sessions" size="sm" variant="secondary">
                      Browse open slots
                    </ButtonLink>
                </div>
              ) : (
                upcoming.map((slot) => (
                  <Link key={slot._id} href="/sessions?view=bookings" className={styles.miniRow}>
                    <Avatar name={slot.mentor?.name ?? '?'} image={slot.mentor?.image} seed={slot.mentor?._id} size={30} />
                    <div className="grow" style={{ minWidth: 0 }}>
                      <div className={cn(styles.miniTitle, 'truncate')}>
                        {SESSION_TYPE_META[slot.sessionType].label} with {slot.mentor?.name}
                      </div>
                      <div className={styles.miniMeta}>{formatDateTime(slot.startAt)}</div>
                    </div>
                    <Chip tone={SESSION_TYPE_META[slot.sessionType].tone}>
                      {formatDayLabel(slot.startAt)}
                    </Chip>
                  </Link>
                ))
              )}
            </div>
          </section>}

          <CampusPulsePanel />
        </div>

        <div className="stack gap-5">
          {inSeason ? <SeasonPanel overview={season.data!} /> : !season.loading && <PipelinePanel quiet={fresh} />}

          {(!fresh || savedComps.length > 0) && <section className={styles.panel}>
            <div className={styles.panelHead}>
              <h3 className={styles.panelTitle}>
                <Swords size={16} style={{ color: 'var(--amber)' }} />
                Tracked competitions
              </h3>
              <Link href="/comps" className={styles.panelLink}>
                Browse <ArrowRight size={12} />
              </Link>
            </div>

            <div className={styles.panelBody}>
              {comps.loading ? (
                <div className="skeleton" style={{ height: 46, margin: 'var(--s-2)' }} />
              ) : savedComps.length === 0 ? (
                <p className={styles.miniEmpty}>
                  Nothing tracked yet. Saving a competition puts its registration deadline straight
                  into your task list.
                </p>
              ) : (
                savedComps.map((comp) => {
                  const deadline = describeDeadline(comp.registrationDeadline);
                  return (
                    <Link key={comp._id} href="/comps?saved=true" className={styles.miniRow}>
                      <div className="grow" style={{ minWidth: 0 }}>
                        <div className={cn(styles.miniTitle, 'truncate')}>{comp.title}</div>
                        <div className={styles.miniMeta}>
                          {comp.host} · closes {deadline.text}
                        </div>
                      </div>
                    </Link>
                  );
                })
              )}
            </div>
          </section>}

          <ImpactPanel quiet={fresh} />

          {me && !fresh && !me.mentorProfile.acceptingBookings && me.canMentor && (
            <Banner
              variant="info"
              icon={<Sparkles size={16} />}
              title="Juniors are looking for slots"
              action={
                <ButtonLink href="/profile" size="sm" variant="soft">
                    Set up hosting
                  </ButtonLink>
              }
            >
              You can host mocks. Publish a couple of windows a week — you set the cap, and requests
              stop at it.
            </Banner>
          )}

        </div>
      </div>

      <LoadProblem error={tasks.error} />
    </>
  );
}

