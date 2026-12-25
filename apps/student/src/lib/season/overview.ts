import type { Actor } from '@campus/core/api/handler';
import { aiConfigured } from '@/lib/ai';
import { aiMeter } from '@campus/core/ai-usage/meter';
import { APPLICATION_STAGE_META } from '@campus/core/constants';
import { startOfDay } from '@campus/core/time';
import Application from '@campus/core/models/Application';
import CompanyVisit from '@campus/core/models/CompanyVisit';
import Contact from '@campus/core/models/Contact';
import InterviewSlot from '@campus/core/models/InterviewSlot';
import PlacementSeason from '@campus/core/models/PlacementSeason';
import { waiting } from '@campus/core/cards/service';
import { comingPractices } from '@campus/core/practice/service';
import { ownReadiness } from '@/lib/readiness/report';
import { audienceFor, seasonPhase, VISIT_WINDOW_MS } from './phase';
import { buildPlan, type PlanFacts } from './plan';
import { serialiseVisit } from './visits';

/** The season that applies to this person: the one under way, else the next. */
export async function currentSeason(actor: Actor, now: Date) {
  return PlacementSeason.findOne({
    campus: actor.campus,
    endsAt: { $gte: startOfDay(now) },
    // Staff oversee every cohort; everyone else sees their own year's.
    ...(actor.canReadReport ? {} : { audience: { $in: audienceFor(actor.senior) } }),
  })
    .sort({ startsAt: 1 })
    .lean();
}

/**
 * Everything the season page and the home panel show one person.
 *
 * Shortlists come from the reader's own pipeline and go to nobody else. The
 * only shared part is the visit calendar, which staff publish.
 */
export async function seasonOverview(actor: Actor, now: Date = new Date()) {
  const season = await currentSeason(actor, now);
  const phase = seasonPhase(season, now);
  const windowEnd = new Date(startOfDay(now).getTime() + VISIT_WINDOW_MS);

  const [visits, applications, contacts, mockBooked, openMockSlots, ai, practices, cards, readiness] = await Promise.all([
    CompanyVisit.find({
      campus: actor.campus,
      startsAt: { $gte: startOfDay(now), $lt: windowEnd },
      ...(actor.canReadReport ? {} : { audience: { $in: audienceFor(actor.senior) } }),
    })
      .sort({ startsAt: 1 })
      .limit(60)
      .lean(),
    Application.find({ user: actor.id }).select('company companyKey role stage rounds').limit(200).lean(),
    Contact.find({ owner: actor.id }).sort({ lastContactedAt: 1 }).select('name company companyKey lastContactedAt').limit(200).lean(),
    InterviewSlot.exists({ bookedBy: actor.id, status: 'booked', startAt: { $gt: now } }),
    InterviewSlot.countDocuments({ campus: actor.campus, status: 'available', startAt: { $gt: now }, mentor: { $ne: actor.id } }),
    aiConfigured ? aiMeter.status(actor, now) : null,
    comingPractices(actor, now),
    waiting(actor, now),
    ownReadiness(actor),
  ]);

  const live = applications.filter((application) => !APPLICATION_STAGE_META[application.stage].closed);
  const tracking = new Set(live.map((application) => application.companyKey));

  const facts: PlanFacts = {
    now,
    rounds: live.flatMap((application) =>
      application.rounds.flatMap((round) =>
        round.scheduledAt
          ? [
              {
                company: application.company,
                companyKey: application.companyKey,
                type: round.type,
                scheduledAt: round.scheduledAt,
                pending: round.outcome === 'pending',
                questionsLogged: round.questionsLogged,
              },
            ]
          : []
      )
    ),
    visits: visits.filter((visit) => !visit.cancelledAt && visit.startsAt > now),
    tracking,
    closed: new Set(applications.filter((a) => APPLICATION_STAGE_META[a.stage].closed).map((a) => a.companyKey)),
    mockBooked: Boolean(mockBooked),
    openMockSlots,
    practiceJoined: practices.joined > 0,
    practicesOpen: practices.open,
    cardsDue: cards.due + cards.fresh,
    aiAvailable: Boolean(ai?.every((quota) => quota.left > 0)),
    contacts: contacts.filter((contact) => tracking.has(contact.companyKey)),
  };

  return {
    season: season
      ? {
          _id: String(season._id),
          name: season.name,
          startsAt: season.startsAt,
          endsAt: season.endsAt,
          audience: season.audience,
        }
      : null,
    phase,
    plan: buildPlan(facts),
    visits: visits.map((visit) => serialiseVisit(visit, tracking)),
    shortlists: live
      .filter((application) => application.stage === 'in_process')
      .map((application) => {
        const next = application.rounds
          .filter((round) => round.outcome === 'pending' && round.scheduledAt && round.scheduledAt > now)
          .sort((a, b) => a.scheduledAt!.getTime() - b.scheduledAt!.getTime())[0];
        return {
          _id: String(application._id),
          company: application.company,
          companyKey: application.companyKey,
          role: application.role,
          nextRound: next ? { type: next.type, label: next.label, scheduledAt: next.scheduledAt! } : null,
        };
      })
      .sort((a, b) => (a.nextRound?.scheduledAt.getTime() ?? Infinity) - (b.nextRound?.scheduledAt.getTime() ?? Infinity)),
    readiness,
    canManage: actor.canReadReport,
  };
}
export type SeasonOverview = Awaited<ReturnType<typeof seasonOverview>>;
