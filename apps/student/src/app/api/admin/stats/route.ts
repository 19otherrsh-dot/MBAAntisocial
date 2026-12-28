import { membersOf } from '@campus/core/membership/access';
import { unlessFew } from '@/lib/readiness/protect';
import { FIVE_MINUTES, remember } from '@campus/core/cache';
import { route, ok } from '@campus/core/api/handler';
import User from '@campus/core/models/User';
import InterviewSlot from '@campus/core/models/InterviewSlot';
import Resource from '@campus/core/models/Resource';
import Application from '@campus/core/models/Application';
import InterviewQuestion from '@campus/core/models/InterviewQuestion';

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * Campus health, for moderators and placement staff.
 *
 * Goes through the shared `route()` wrapper rather than re-implementing the
 * session check inline: `requireModerator` is enforced in one place, and the
 * error envelope matches every other endpoint.
 *
 * The figures are chosen to answer the question a placement cell actually has —
 * *is this batch prepared* — which is the one thing the incumbent placement
 * ERPs cannot report, because they only ever see outcomes.
 */
async function healthOf(campus: string) {
  const activeSince = new Date(Date.now() - THIRTY_DAYS_MS);

  const [
    totalUsers,
    activeUsers,
    completedSessions,
    noShowSessions,
    openSlots,
    hostingMentors,
    totalMentors,
    studentsWithSession,
    totalResources,
    trackedApplications,
    offers,
    questionsLogged,
  ] = await Promise.all([
    User.countDocuments(membersOf(campus)),
    User.countDocuments({ ...membersOf(campus, { active: true }), lastCheckInAt: { $gte: activeSince } }),
    InterviewSlot.countDocuments({ campus, status: 'completed' }),
    InterviewSlot.countDocuments({ campus, status: 'no_show' }),
    InterviewSlot.countDocuments({ campus, status: 'available', startAt: { $gte: new Date() } }),
    User.countDocuments({ ...membersOf(campus), 'mentorProfile.acceptingBookings': true }),
    User.countDocuments(membersOf(campus, { senior: true })),
    // Batch readiness: how many people have actually sat one, not how many
    // could have. This is the headline number for a placement cell.
    InterviewSlot.distinct('bookedBy', { campus, status: 'completed' }).then((ids) => ids.length),
    Resource.countDocuments({ campus, hiddenAt: { $exists: false } }),
    Application.countDocuments({ campus }),
    Application.countDocuments({ campus, stage: 'offer' }),
    InterviewQuestion.countDocuments({ campus, hiddenAt: { $exists: false } }),
  ]);

  const juniors = await User.countDocuments(membersOf(campus, { senior: false }));

  return {
    engagement: {
      totalUsers,
      activeUsers,
      activeShare: totalUsers === 0 ? 0 : Math.round((activeUsers / totalUsers) * 100),
    },
    preparation: {
      completedSessions,
      // A handful of people is not a statistic, and moderators are their classmates.
      noShowSessions: unlessFew(noShowSessions),
      openSlots,
      studentsWithSession: unlessFew(studentsWithSession),
      /** The share of juniors who have completed at least one mock. */
      readinessShare: unlessFew(studentsWithSession) === null ? null : juniors === 0 ? 0 : Math.round((studentsWithSession / juniors) * 100),
    },
    contribution: {
      hostingMentors,
      totalMentors,
      mentorShare: totalMentors === 0 ? 0 : Math.round((hostingMentors / totalMentors) * 100),
      totalResources,
      questionsLogged,
    },
    outcomes: { trackedApplications, offers: unlessFew(offers) },
  };
}

export const GET = route({ requireModerator: true }, async ({ actor }) => {
  const health = await remember(`health:${actor.campus}`, FIVE_MINUTES, () => healthOf(actor.campus));
  /*
   * Pipeline-derived figures are for institute staff only. Moderation and
   * staff access are separate grants: a student moderator hides content, and
   * does not get a view of how many classmates hold offers by implication.
   * Decided for whoever asks, since what is remembered is shared.
   */
  return ok({ ...health, outcomes: actor.canReadReport ? health.outcomes : null });
});
