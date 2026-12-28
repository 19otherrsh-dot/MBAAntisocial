'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CalendarDays, CalendarRange, ListChecks, Pencil, Plus, Target } from 'lucide-react';
import LoadProblem from '@campus/ui/LoadProblem';
import Button from '@campus/ui/Button';
import { Banner, EmptyState } from '@campus/ui/Display';
import PlanList from '@/components/season/PlanList';
import ReadinessPanel from '@/components/season/ReadinessPanel';
import SeasonHero from '@/components/season/SeasonHero';
import VisitList from '@/components/season/VisitList';
import type { SeasonOverview, Visit } from '@/components/season/types';
import { useApiQuery } from '@campus/ui/client/hooks';
import { ROUND_TYPE_META } from '@campus/core/constants';
import { cn, formatDate, formatDateTime } from '@campus/core/utils';
import { SeasonDialog, VisitDialog } from './StaffDialogs';
import styles from '../app.module.css';

export default function SeasonPage() {
  const overview = useApiQuery<SeasonOverview>('/api/season');
  const calendar = useApiQuery<{ visits: Visit[] }>('/api/season/visits');
  const [editingSeason, setEditingSeason] = useState(false);
  const [editingVisit, setEditingVisit] = useState<Visit | 'new' | null>(null);

  if (overview.error) return <LoadProblem error={overview.error} />;
  if (!overview.data) return <div className="skeleton" style={{ height: 480 }} />;

  const { season, phase, plan, shortlists, readiness, canManage } = overview.data;
  const visits = calendar.data?.visits ?? [];
  const reload = () => {
    setEditingSeason(false);
    setEditingVisit(null);
    overview.refetch();
    calendar.refetch();
  };

  const visitsPanel = (
    <section className={styles.panel} aria-label="Company visits">
      <div className={styles.panelHead}>
        <h3 className={styles.panelTitle}>
          <CalendarDays size={16} style={{ color: 'var(--amber)' }} />
          Coming to campus
        </h3>
        <Link href="/companies" className={styles.panelLink}>
          Companies <ArrowRight size={12} />
        </Link>
      </div>
      <div className={styles.panelBody}>
        {calendar.error ? (
          <LoadProblem error={calendar.error} />
        ) : calendar.loading ? (
          <div className="skeleton" style={{ height: 120 }} />
        ) : visits.length === 0 ? (
          <EmptyState
            art={<CalendarRange size={36} strokeWidth={1.4} />}
            title="No visits listed"
            body={
              canManage
                ? 'Add talks, tests, and interview days. Students tracking the company are reminded the day before.'
                : 'Visits appear here once your placement office adds them.'
            }
            action={canManage && <Button onClick={() => setEditingVisit('new')}>Add a visit</Button>}
          />
        ) : (
          <VisitList
            visits={visits}
            actions={
              canManage
                ? (visit) =>
                    !visit.cancelled && (
                      <Button
                        size="sm"
                        variant="ghost"
                        icon={<Pencil size={14} />}
                        aria-label={`Edit ${visit.company} visit`}
                        onClick={() => setEditingVisit(visit)}
                      />
                    )
                : undefined
            }
          />
        )}
      </div>
    </section>
  );

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h2 className={styles.pageTitle}>Season</h2>
          <p className={styles.pageSubtitle}>{canManage ? 'The dates, and which companies come when. Students plan their days by it.' : 'What is coming, and what is worth doing about it today.'}</p>
        </div>
        {canManage && (
          <div className="row gap-2 wrap">
            <Button variant="secondary" icon={<Pencil size={15} />} onClick={() => setEditingSeason(true)}>
              {season ? 'Season dates' : 'Set season dates'}
            </Button>
            <Button icon={<Plus size={16} />} onClick={() => setEditingVisit('new')}>
              Add a visit
            </Button>
          </div>
        )}
      </div>

      {season && phase.state !== 'off' ? (
        <SeasonHero season={season} phase={phase} advice={!canManage} />
      ) : season ? (
        <Banner variant="info">
          {season.name} starts {formatDate(season.startsAt)}. The countdown begins eight weeks before.
        </Banner>
      ) : (
        <Banner variant="info">
          {canManage
            ? 'Set the season’s dates and every student gets a countdown and a plan for the day.'
            : 'Your placement office has not set this season’s dates yet. Your plan below works without them.'}
        </Banner>
      )}

      {canManage ? visitsPanel : (
        <div className={styles.homeColumns}>
          <div className="stack gap-5">
            <section className={styles.panel} aria-label="Today’s plan">
              <div className={styles.panelHead}>
                <h3 className={styles.panelTitle}>
                  <ListChecks size={16} style={{ color: 'var(--teal)' }} />
                  Today’s plan
                </h3>
              </div>
              <PlanList plan={plan} />
            </section>
            {visitsPanel}
          </div>
          <div className="stack gap-5">
            {readiness && <ReadinessPanel steps={readiness} />}
            <section className={styles.panel} aria-label="Your shortlists">
              <div className={styles.panelHead}>
                <h3 className={styles.panelTitle}>
                  <Target size={16} style={{ color: 'var(--violet)' }} />
                  Your shortlists
                </h3>
                <Link href="/pipeline" className={styles.panelLink}>
                  Pipeline <ArrowRight size={12} />
                </Link>
              </div>
              <div className={styles.panelBody}>
                {shortlists.length === 0 ? (
                  <p className={styles.miniEmpty}>
                    Companies you mark “In process” in your pipeline show up here with their next round. Only you see this list.
                  </p>
                ) : (
                  shortlists.map((item) => (
                    <Link key={item._id} href={`/companies/${item.companyKey}`} className={styles.miniRow}>
                      <div className="grow" style={{ minWidth: 0 }}>
                        <div className={cn(styles.miniTitle, 'truncate')}>
                          {item.company} · {item.role}
                        </div>
                        <div className={styles.miniMeta}>
                          {item.nextRound
                            ? `${item.nextRound.label || ROUND_TYPE_META[item.nextRound.type].label}, ${formatDateTime(item.nextRound.scheduledAt)}`
                            : 'No round scheduled'}
                        </div>
                      </div>
                    </Link>
                  ))
                )}
              </div>
            </section>
          </div>
        </div>
      )}

      {editingSeason && <SeasonDialog season={season} onClose={() => setEditingSeason(false)} onDone={reload} />}
      {editingVisit && (
        <VisitDialog
          visit={editingVisit === 'new' ? null : editingVisit}
          onClose={() => setEditingVisit(null)}
          onDone={reload}
        />
      )}
    </>
  );
}
