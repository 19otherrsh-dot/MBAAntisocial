import { batchAt, share } from '@/lib/batch';
import { unlessFew } from '@/lib/readiness/protect';
import { FIVE_MINUTES, remember } from '@campus/core/cache';
import { route, ok } from '@campus/core/api/handler';
import InterviewSlot from '@campus/core/models/InterviewSlot';
import Resource from '@campus/core/models/Resource';
import Application from '@campus/core/models/Application';
import InterviewQuestion from '@campus/core/models/InterviewQuestion';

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
  const [
    { juniors, seniors, hosting, active30d, practised },
    completedSessions,
    noShowSessions,
    openSlots,
    totalResources,
    trackedApplications,
    offers,
    questionsLogged,
  ] = await Promise.all([
    batchAt(campus),
    InterviewSlot.countDocuments({ campus, status: 'completed' }),
    InterviewSlot.countDocuments({ campus, status: 'no_show' }),
    InterviewSlot.countDocuments({ campus, status: 'available', startAt: { $gte: new Date() } }),
    Resource.countDocuments({ campus, hiddenAt: { $exists: false } }),
    Application.countDocuments({ campus }),
    Application.countDocuments({ campus, stage: 'offer' }),
    InterviewQuestion.countDocuments({ campus, hiddenAt: { $exists: false } }),
  ]);

  const studentsWithSession = unlessFew(practised);
  return {
    engagement: { totalUsers: juniors + seniors, activeUsers: active30d, activeShare: share(active30d, juniors + seniors) },
    preparation: {
      completedSessions,
      // A handful of people is not a statistic, and moderators are their classmates.
      noShowSessions: unlessFew(noShowSessions),
      openSlots,
      /** Juniors who have sat at least one, and their share: the headline number for a placement cell. */
      studentsWithSession,
      readinessShare: studentsWithSession === null ? null : share(studentsWithSession, juniors),
    },
    contribution: {
      hostingMentors: hosting,
      totalMentors: seniors,
      mentorShare: share(hosting, seniors),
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
