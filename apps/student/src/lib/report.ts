import { membersOf } from '@campus/core/membership/access';
import { unlessFew } from './readiness/protect';
import User from '@campus/core/models/User';
import InterviewSlot from '@campus/core/models/InterviewSlot';
import Resource from '@campus/core/models/Resource';
import Application from '@campus/core/models/Application';
import InterviewQuestion from '@campus/core/models/InterviewQuestion';
import {
  MIN_REPORTABLE_COHORT,
  APPLICATION_STAGES,
  ROLE_TRACK_META,
  type ApplicationStage,
  type RoleTrack,
} from '@campus/core/constants';

/**
 * The campus report.
 *
 * Answers the one question a placement cell has that no incumbent system can:
 * *is this batch actually prepared*. The placement ERPs record outcomes — who
 * got which offer — which is only knowable after it is too late to act. These
 * figures are all leading indicators.
 *
 * Every breakdown passes through `suppress()`. Individual pipelines are private
 * by construction, and a thin aggregate leaks them straight back: on a small
 * campus, "one applicant to Company X, rejected" names that person as surely as
 * a list would.
 */

const DAY_MS = 86_400_000;

export interface Trend {
  label: string;
  value: number;
}

export interface FunnelStage {
  stage: ApplicationStage;
  label: string;
  /** Null when it is more than none and fewer than the floor: one offer is one person’s news. */
  count: number | null;
}

export interface CoverageGap {
  label: string;
  detail: string;
  severity: 'high' | 'medium';
}

export interface CampusReport {
  campus: string;
  generatedAt: string;
  cohort: { juniors: number; seniors: number; total: number; active30d: number };
  readiness: {
    /** Null, with the share, when a handful have: "1 of 5" is somebody. */
    studentsWithSession: number | null;
    readinessShare: number | null;
    completedSessions: number;
    noShows: number | null;
    openSlots: number;
    slotsNextFortnight: number;
  };
  supply: {
    hostingMentors: number;
    eligibleMentors: number;
    mentorShare: number;
    medianSessionsPerHost: number;
  };
  library: { resources: number; coursesCovered: number; questions: number; companiesCovered: number };
  funnel: FunnelStage[];
  byTrack: Array<{ track: RoleTrack; label: string; students: number; offers: number | null }>;
  weeklySessions: Trend[];
  gaps: CoverageGap[];
  /** True when any breakdown was withheld for being too thin to publish. */
  suppressedAny: boolean;
  minCohort: number;
}

/** Drops any grouping thinner than the disclosure floor. */
function suppress<T extends { students: number }>(rows: T[]): { rows: T[]; suppressed: boolean } {
  const kept = rows.filter((row) => row.students >= MIN_REPORTABLE_COHORT);
  return { rows: kept, suppressed: kept.length !== rows.length };
}

function share(part: number, whole: number): number {
  return whole === 0 ? 0 : Math.round((part / whole) * 100);
}

export async function buildCampusReport(campus: string): Promise<CampusReport> {
  const now = new Date();
  const activeSince = new Date(now.getTime() - 30 * DAY_MS);
  const fortnight = new Date(now.getTime() + 14 * DAY_MS);
  const twelveWeeksAgo = new Date(now.getTime() - 84 * DAY_MS);

  const [
    juniors,
    seniors,
    total,
    active30d,
    completedSessions,
    noShows,
    openSlots,
    slotsNextFortnight,
    hostingMentors,
    eligibleMentors,
    resources,
    coursesCovered,
    questions,
    companiesCovered,
    studentsWithSessionIds,
  ] = await Promise.all([
    User.countDocuments(membersOf(campus, { senior: false })),
    User.countDocuments(membersOf(campus, { senior: true })),
    User.countDocuments(membersOf(campus)),
    User.countDocuments({ ...membersOf(campus, { active: true }), lastCheckInAt: { $gte: activeSince } }),
    InterviewSlot.countDocuments({ campus, status: 'completed' }),
    InterviewSlot.countDocuments({ campus, status: 'no_show' }),
    InterviewSlot.countDocuments({ campus, status: 'available', startAt: { $gte: now } }),
    InterviewSlot.countDocuments({
      campus,
      status: 'available',
      startAt: { $gte: now, $lte: fortnight },
    }),
    User.countDocuments({ ...membersOf(campus), 'mentorProfile.acceptingBookings': true }),
    User.countDocuments(membersOf(campus, { senior: true })),
    Resource.countDocuments({ campus, hiddenAt: { $exists: false } }),
    Resource.distinct('course', { campus, hiddenAt: { $exists: false } }).then((v) => v.length),
    InterviewQuestion.countDocuments({ campus, hiddenAt: { $exists: false } }),
    InterviewQuestion.distinct('companyKey', { campus, hiddenAt: { $exists: false } }).then(
      (v) => v.length
    ),
    InterviewSlot.distinct('bookedBy', { campus, status: 'completed' }),
  ]);

  const studentsWithSession = unlessFew(studentsWithSessionIds.length);

  // ── Funnel ───────────────────────────────────────────────────────────────
  const stageCounts = await Application.aggregate<{ _id: ApplicationStage; count: number }>([
    { $match: { campus } },
    { $group: { _id: '$stage', count: { $sum: 1 } } },
  ]);
  const stageMap = new Map(stageCounts.map((row) => [row._id, row.count]));

  const funnel: FunnelStage[] = APPLICATION_STAGES.map((stage) => ({
    stage,
    label: stage.replace(/_/g, ' '),
    count: unlessFew(stageMap.get(stage) ?? 0),
  }));

  // ── By track ─────────────────────────────────────────────────────────────
  const trackRows = await Application.aggregate<{
    _id: RoleTrack;
    students: number;
    offers: number;
  }>([
    { $match: { campus } },
    {
      $group: {
        _id: '$track',
        // Distinct students, not applications — one person chasing eight
        // consulting firms is one student, and counting rows would both
        // overstate demand and defeat the disclosure floor.
        students: { $addToSet: '$user' },
        offers: { $sum: { $cond: [{ $eq: ['$stage', 'offer'] }, 1, 0] } },
      },
    },
    { $project: { students: { $size: '$students' }, offers: 1 } },
  ]);

  const { rows: keptTracks, suppressed: tracksSuppressed } = suppress(
    trackRows.map((row) => ({
      track: row._id,
      label: ROLE_TRACK_META[row._id]?.label ?? row._id,
      students: row.students,
      offers: unlessFew(row.offers),
    }))
  );

  // ── Weekly sessions, last twelve weeks ───────────────────────────────────
  const weekly = await InterviewSlot.aggregate<{ _id: number; count: number }>([
    { $match: { campus, status: 'completed', completedAt: { $gt: twelveWeeksAgo, $lte: now } } },
    { $group: { _id: { $floor: { $divide: [{ $subtract: [now, '$completedAt'] }, 7 * DAY_MS] } }, count: { $sum: 1 } } },
  ]);
  // The weeks with none are in it too. Without them a quiet term would look like a short one.
  const ago = new Map(weekly.map((row) => [row._id, row.count]));
  const weeklySessions: Trend[] = Array.from({ length: 12 }, (_, i) => 11 - i).map((week) => ({
    label: new Date(now.getTime() - (week + 1) * 7 * DAY_MS).toISOString().slice(0, 10), value: ago.get(week) ?? 0,
  }));

  // ── Median sessions per host ─────────────────────────────────────────────
  const perHost = await InterviewSlot.aggregate<{ _id: unknown; count: number }>([
    { $match: { campus, status: 'completed' } },
    { $group: { _id: '$mentor', count: { $sum: 1 } } },
    { $sort: { count: 1 } },
  ]);

  // Median, not mean: hosting is heavily skewed, and one senior who ran forty
  // sessions would otherwise read as healthy participation across the board.
  const medianSessionsPerHost =
    perHost.length === 0 ? 0 : perHost[Math.floor(perHost.length / 2)].count;

  // ── Gaps: the part a placement cell can actually act on ──────────────────
  const gaps: CoverageGap[] = [];
  const readinessShare = studentsWithSession === null ? null : share(studentsWithSession, juniors);

  if (slotsNextFortnight === 0) {
    gaps.push({
      label: 'No slots in the next fortnight',
      detail: 'Juniors have nothing bookable. Ask seniors to publish availability.',
      severity: 'high',
    });
  }
  if ((readinessShare === null || readinessShare < 40) && juniors >= MIN_REPORTABLE_COHORT) {
    gaps.push({
      label: readinessShare === null ? `Fewer than ${MIN_REPORTABLE_COHORT} students have sat a mock` : `Only ${readinessShare}% of juniors have sat a mock`,
      detail: 'The strongest single predictor of interview performance is having done one before.',
      severity: 'high',
    });
  }
  if (share(hostingMentors, eligibleMentors) < 25 && eligibleMentors >= MIN_REPORTABLE_COHORT) {
    gaps.push({
      label: 'Senior participation is thin',
      detail: `${hostingMentors} of ${eligibleMentors} seniors are accepting bookings.`,
      severity: 'high',
    });
  }
  if (companiesCovered < 10) {
    gaps.push({
      label: 'Interview intel is sparse',
      detail: `${companiesCovered} companies covered. Prompt this season's interviewees to debrief.`,
      severity: 'medium',
    });
  }
  if (coursesCovered < 6) {
    gaps.push({
      label: 'Resource library is thin',
      detail: `${coursesCovered} courses have material. Most terms run eight to ten.`,
      severity: 'medium',
    });
  }

  return {
    campus,
    generatedAt: now.toISOString(),
    cohort: { juniors, seniors, total, active30d },
    readiness: {
      studentsWithSession,
      readinessShare,
      completedSessions,
      noShows: unlessFew(noShows),
      openSlots,
      slotsNextFortnight,
    },
    supply: {
      hostingMentors,
      eligibleMentors,
      mentorShare: share(hostingMentors, eligibleMentors),
      medianSessionsPerHost,
    },
    library: { resources, coursesCovered, questions, companiesCovered },
    funnel,
    byTrack: keptTracks,
    weeklySessions,
    gaps,
    suppressedAny: tracksSuppressed || funnel.some(({ count }) => count === null) || keptTracks.some(({ offers }) => offers === null),
    minCohort: MIN_REPORTABLE_COHORT,
  };
}

const orFew = (value: number | null): string => (value === null ? `Under ${MIN_REPORTABLE_COHORT}` : String(value));

/** Flattens the report into CSV — placement cells live in spreadsheets. */
export function reportToCsv(report: CampusReport): string {
  const rows: Array<[string, string, string]> = [
    ['Section', 'Metric', 'Value'],
    ['Cohort', 'Juniors', String(report.cohort.juniors)],
    ['Cohort', 'Seniors', String(report.cohort.seniors)],
    ['Cohort', 'Total registered', String(report.cohort.total)],
    ['Cohort', 'Active last 30 days', String(report.cohort.active30d)],
    ['Readiness', 'Juniors with a completed mock', orFew(report.readiness.studentsWithSession)],
    ['Readiness', 'Readiness share (%)', orFew(report.readiness.readinessShare)],
    ['Readiness', 'Sessions completed', String(report.readiness.completedSessions)],
    ['Readiness', 'No-shows', orFew(report.readiness.noShows)],
    ['Readiness', 'Slots open now', String(report.readiness.openSlots)],
    ['Readiness', 'Slots in next fortnight', String(report.readiness.slotsNextFortnight)],
    ['Supply', 'Seniors accepting bookings', String(report.supply.hostingMentors)],
    ['Supply', 'Seniors in all', String(report.supply.eligibleMentors)],
    ['Supply', 'Participation share (%)', String(report.supply.mentorShare)],
    ['Supply', 'Median sessions per host', String(report.supply.medianSessionsPerHost)],
    ['Library', 'Resources shared', String(report.library.resources)],
    ['Library', 'Courses covered', String(report.library.coursesCovered)],
    ['Library', 'Interview questions logged', String(report.library.questions)],
    ['Library', 'Companies covered', String(report.library.companiesCovered)],
    ...report.funnel.map(
      (stage) => ['Pipeline', `Applications — ${stage.label}`, orFew(stage.count)] as [string, string, string]
    ),
    ...report.byTrack.map(
      (row) => ['By track', `${row.label} — students`, String(row.students)] as [string, string, string]
    ),
    ...report.weeklySessions.map(
      (week) => ['Weekly sessions', week.label, String(week.value)] as [string, string, string]
    ),
  ];

  // Quote every field and double any embedded quotes, so a campus name with a
  // comma cannot shift every subsequent column.
  return rows.map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(',')).join('\r\n');
}
