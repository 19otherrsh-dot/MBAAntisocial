'use client';

import { Building2, Download, TriangleAlert, RefreshCw } from 'lucide-react';
import LoadProblem from '@campus/ui/LoadProblem';
import Button from '@campus/ui/Button';
import ButtonLink from '@campus/ui/ButtonLink';
import { Chip, EmptyState, Explain, Stat } from '@campus/ui/Display';
import { useApiQuery } from '@campus/ui/client/hooks';
import { useMe } from '@/lib/client/me';
import { STAFF_ROLES, APPLICATION_STAGE_META } from '@campus/core/constants';
import { cn, formatDateTime, pluralise } from '@campus/core/utils';
import Columns from '@/components/charts/Columns';
import Readiness from './Readiness';
import type { CampusReport, FunnelStage } from '@/lib/report';
import styles from '../app.module.css';

/**
 * The placement-cell view.
 *
 * Deliberately its own route rather than a tab inside moderation: the two
 * audiences are different people with different permissions, and a placement
 * officer should never land on a page whose other half hides student posts.
 */
export default function CampusReportPage() {
  const { me, loading: meLoading } = useMe();
  const canRead = me ? STAFF_ROLES.includes(me.role) : false;

  const { data, loading, error, refetch } = useApiQuery<{ report: CampusReport }>(
    canRead ? '/api/campus/report' : null
  );

  if (meLoading) return <div className="skeleton" style={{ height: 300 }} />;

  if (!canRead) {
    return (
      <EmptyState
        art={<Building2 size={40} strokeWidth={1.4} />}
        title="Institute staff only"
        body="This report is for your placement office. It contains no individual student data — only campus-level figures — but access is still limited to staff accounts."
      />
    );
  }

  const report = data?.report;

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h2 className={styles.pageTitle}>Campus report</h2>
          <p className={styles.pageSubtitle}>
            {report ? `${report.campus} · generated ${formatDateTime(report.generatedAt)}` : 'Loading…'}
          </p>
        </div>
        <div className="row gap-2">
          <Button variant="secondary" icon={<RefreshCw size={15} />} onClick={refetch}>
            Refresh
          </Button>
          <ButtonLink plain href="/api/campus/report?format=csv" download icon={<Download size={16} />}>Export CSV</ButtonLink>
        </div>
      </div>

      <Explain title="What these figures are for">
        Placement portals record outcomes, which are only known once it is too late to act on them. Everything here comes earlier: the state of
        preparation while there is still a term left to change it.
      </Explain>

      <Readiness />

      <LoadProblem error={error} />

      {loading || !report ? (
        <div className={styles.reportGrid}>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="skeleton" style={{ height: 150 }} />
          ))}
        </div>
      ) : (
        <>
          {report.gaps.length > 0 && (
            <section className={styles.section}>
              <h3 className={styles.sectionHead}>
                <TriangleAlert size={15} style={{ color: 'var(--amber)' }} />
                Where to intervene
                <span className={styles.sectionCount}>{report.gaps.length}</span>
              </h3>
              <div className={styles.gapList}>
                {report.gaps.map((gap) => (
                  <div
                    key={gap.label}
                    className={cn(
                      styles.gapRow,
                      gap.severity === 'high' ? styles.gapHigh : styles.gapMedium
                    )}
                  >
                    <div>
                      <div className={styles.gapLabel}>{gap.label}</div>
                      <p className={styles.gapDetail}>{gap.detail}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          <div className={styles.statStrip}>
            <Stat
              value={report.readiness.readinessShare === null ? `Under ${report.minCohort}` : `${report.readiness.readinessShare}%`}
              label="Juniors mock-ready"
              meta={report.readiness.studentsWithSession === null ? 'people so far' : `${report.readiness.studentsWithSession} of ${report.cohort.juniors}`}
              tone={(report.readiness.readinessShare ?? 0) >= 50 ? 'teal' : 'amber'}
            />
            <Stat
              value={`${report.supply.mentorShare}%`}
              label="Seniors hosting"
              meta={`${report.supply.hostingMentors} of ${report.supply.eligibleMentors}`}
              tone={report.supply.mentorShare >= 30 ? 'teal' : 'amber'}
            />
            <Stat
              value={report.readiness.slotsNextFortnight}
              label="Slots next fortnight"
              meta="Bookable right now"
              tone={report.readiness.slotsNextFortnight === 0 ? 'rose' : undefined}
            />
            <Stat
              value={`${Math.round((report.cohort.active30d / Math.max(report.cohort.total, 1)) * 100)}%`}
              label="Active this month"
              meta={`${report.cohort.active30d} of ${report.cohort.total}`}
            />
          </div>

          <div className={styles.reportGrid}>
            <section className={styles.reportCard}>
              <div className={styles.reportCardHead}>
                <span className={styles.reportCardTitle}>From applying to an offer</span>
                <Chip outline>Self-reported</Chip>
              </div>
              <FunnelChart stages={report.funnel} />
              <p className={styles.reportCaption}>
                Students keep these themselves, so it is a sample and not the official register. It moves earlier.
              </p>
            </section>

            <section className={styles.reportCard}>
              <div className={styles.reportCardHead}>
                <span className={styles.reportCardTitle}>Sessions completed</span>
                <Chip outline>12 weeks</Chip>
              </div>
              <Columns
                label="Sessions completed each week"
                points={report.weeklySessions.map(({ label, value }, i, all) => ({
                  key: label, value, label: (all.length - 1 - i) % 4 === 0 ? formatDay(label) : '', description: `Week from ${formatDay(label)}: ${pluralise(value, 'session')}`,
                }))}
              />
              <p className={styles.reportCaption}>
                {report.readiness.completedSessions} all time ·{' '}
                {report.readiness.noShows ?? `under ${report.minCohort}`} no-shows · median{' '}
                {report.supply.medianSessionsPerHost} per host
              </p>
            </section>

            <section className={styles.reportCard}>
              <div className={styles.reportCardHead}>
                <span className={styles.reportCardTitle}>Demand by track</span>
              </div>
              {report.byTrack.length === 0 ? (
                <p className={styles.reportCaption}>
                  No track has {report.minCohort} or more students tracking a process yet.
                </p>
              ) : (
                <table className={styles.trackTable}>
                  <thead>
                    <tr>
                      <th scope="col">Track</th>
                      <th scope="col">Students</th>
                      <th scope="col">Offers</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.byTrack
                      .slice()
                      .sort((a, b) => b.students - a.students)
                      .map((row) => (
                        <tr key={row.track}>
                          <td>{row.label}</td>
                          <td>{row.students}</td>
                          <td>{row.offers ?? `Under ${report.minCohort}`}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              )}
            </section>

            <section className={styles.reportCard}>
              <div className={styles.reportCardHead}>
                <span className={styles.reportCardTitle}>Knowledge base</span>
              </div>
              <div className="row gap-5 wrap">
                <div>
                  <div className={styles.reportHeadline}>{report.library.questions}</div>
                  <div className={styles.reportCaption}>
                    interview questions across {pluralise(report.library.companiesCovered, 'company', 'companies')}
                  </div>
                </div>
                <div>
                  <div className={styles.reportHeadline}>{report.library.resources}</div>
                  <div className={styles.reportCaption}>
                    resources across {pluralise(report.library.coursesCovered, 'course')}
                  </div>
                </div>
              </div>
              <p className={styles.reportCaption}>Shared by your own students, and kept for whoever comes next.</p>
            </section>
          </div>

          <p className={styles.reportCaption}>
            Nobody is named here, and nobody can be worked out: a figure about fewer than {report.minCohort} students is never given.
            {report.suppressedAny && ' Some are left out for that reason.'}
          </p>
        </>
      )}
    </>
  );
}

function FunnelChart({ stages }: { stages: FunnelStage[] }) {
  const max = Math.max(...stages.map((stage) => stage.count ?? 0), 1);

  return (
    <div className={styles.funnel}>
      {stages.map((stage) => {
        const meta = APPLICATION_STAGE_META[stage.stage];
        return (
          <div key={stage.stage} className={styles.funnelRow}>
            <span className={styles.funnelLabel}>{meta?.label ?? stage.label}</span>
            <div className={styles.funnelTrack}>
              <div
                className={styles.funnelBar}
                style={{
                  width: stage.count === null ? '3%' : `${Math.max((stage.count / max) * 100, stage.count > 0 ? 3 : 0)}%`,
                  background: `var(--${meta?.tone ?? 'slate'})`,
                }}
              />
            </div>
            <span className={styles.funnelValue}>{stage.count ?? 'Under 5'}</span>
          </div>
        );
      })}
    </div>
  );
}

/** "12 Oct", in the week’s own terms. */
const formatDay = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
