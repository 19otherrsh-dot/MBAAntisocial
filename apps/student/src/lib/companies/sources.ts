import { membersOf, seenFrom } from '@campus/core/membership/access';
import type { Actor } from '@campus/core/api/handler';
import { companyKeyOf } from '@campus/core/company';
import { MENTOR_ROLES, MIN_REPORTABLE_COHORT } from '@campus/core/constants';
import { publicOffer } from '@/lib/offers';
import { audienceFor } from '@/lib/season/phase';
import { serialiseVisit } from '@/lib/season/visits';
import { startOfDay } from '@campus/core/time';
import Application, { serialiseRound } from '@campus/core/models/Application';
import CaseComp from '@campus/core/models/CaseComp';
import CompanyVisit from '@campus/core/models/CompanyVisit';
import Contact from '@campus/core/models/Contact';
import InterviewQuestion from '@campus/core/models/InterviewQuestion';
import InterviewSlot from '@campus/core/models/InterviewSlot';
import Job from '@campus/core/models/Job';
import Offer from '@campus/core/models/Offer';
import { ReferralOpening } from '@campus/core/models/Referral';
import { instituteFor } from '@campus/core/institutes/directory';
import { mayAsk } from '@campus/core/mentoring/find';
import User, { averageRating } from '@campus/core/models/User';

/**
 * What a company page is made of.
 *
 * Each source answers one question about one company, for one reader, and
 * applies its own privacy rule: shared sources filter on campus, private ones
 * on the reader. The page is the sum of `COMPANY_SOURCES`, loaded together, so
 * a new section is a new source and nothing else on the server changes.
 */
export interface CompanyQuery {
  actor: Actor;
  key: string;
  now: Date;
}

export interface CompanySource<T> {
  load(query: CompanyQuery): Promise<T>;
}

const source = <T>(load: (query: CompanyQuery) => Promise<T>): CompanySource<T> => ({ load });

/** What panels asked here. Bylines are left to the full intel page. */
const questions = source(async ({ actor, key }) => {
  const filter = { campus: actor.campus, companyKey: key, hiddenAt: { $exists: false } };
  const [items, rounds] = await Promise.all([
    InterviewQuestion.find(filter)
      .sort({ upvoteCount: -1, askedAt: -1 })
      .limit(5)
      .select('company role question guidance roundType difficulty askedAt upvoteCount verified')
      .lean(),
    InterviewQuestion.aggregate<{ _id: string; count: number }>([
      { $match: filter },
      { $group: { _id: '$roundType', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
  ]);
  return {
    total: rounds.reduce((sum, round) => sum + round.count, 0),
    /** Which rounds this company runs here, by how often they were logged. */
    rounds: rounds.map((round) => ({ type: round._id, count: round.count })),
    items: items.map((item) => ({ ...item, _id: String(item._id) })),
  };
});

/** Anonymous reports, banded; an average only when enough people reported. */
const offers = source(async ({ actor, key }) => {
  const filter = { campus: actor.campus, companyKey: key };
  const [recent, [summary]] = await Promise.all([
    Offer.find(filter).sort({ createdAt: -1 }).limit(5).lean(),
    Offer.aggregate<{ count: number; avgBase: number }>([
      { $match: { ...filter, offerType: 'full_time' } },
      { $group: { _id: null, count: { $sum: 1 }, avgBase: { $avg: '$baseSalary' } } },
    ]),
  ]);
  return {
    total: await Offer.countDocuments(filter),
    averageBase: summary && summary.count >= MIN_REPORTABLE_COHORT ? Math.round(summary.avgBase) : null,
    minCohort: MIN_REPORTABLE_COHORT,
    items: recent.map(publicOffer),
  };
});

/** The reader's own Black Book entries here. Never anyone else's. */
const contacts = source(async ({ actor, key }) => {
  const items = await Contact.find({ owner: actor.id, companyKey: key })
    .sort({ lastContactedAt: 1 })
    .limit(10)
    .select('name company role status lastContactedAt')
    .lean();
  return items.map((item) => ({ ...item, _id: String(item._id) }));
});

/** Seniors and alumni who listed this company on their hosting profile, and their open slots. */
const mentors = source(async ({ actor, key, now }) => {
  // Mentors type company names too, so they are matched by key, in memory. A
  // campus has hundreds of hosts at most.
  const hosts = await User.find({
    ...membersOf(actor.campus, { role: { $in: MENTOR_ROLES }, active: true }),
    _id: { $ne: actor.id },
    'mentorProfile.acceptingBookings': true,
    'mentorProfile.companies.0': { $exists: true },
  })
    .select('name image campus batch portal course department years year senior role memberships mentorProfile.companies mentorProfile.headline mentorRating')
    .limit(1000)
    .lean();
  const matching = hosts.filter((host) => host.mentorProfile.companies.some((name) => companyKeyOf(name) === key)).slice(0, 8);
  const slots = await InterviewSlot.find({
    campus: actor.campus,
    mentor: { $in: matching.map((host) => host._id) },
    status: 'available',
    startAt: { $gt: now },
  })
    .sort({ startAt: 1 })
    .select('mentor startAt sessionType')
    .limit(100)
    .lean();
  return matching.map((host) => {
    const own = slots.filter((slot) => String(slot.mentor) === String(host._id));
    return {
      _id: String(host._id),
      name: host.name,
      image: host.image ?? '',
      role: seenFrom(actor.campus, host).role,
      headline: host.mentorProfile.headline,
      rating: averageRating(host.mentorRating),
      openSlots: own.length,
      nextSlot: own[0] ? { startAt: own[0].startAt, sessionType: own[0].sessionType } : null,
    };
  });
});

/** Live posts and competitions that name this company. */
const opportunities = source(async ({ actor, key, now }) => {
  // Referrals only for those who may ask for one, where there are alumni to ask.
  const asks = mayAsk(actor.role) && (await instituteFor(actor.campus)).apps.alumni;
  const [referrals, jobs, comps] = await Promise.all([
    asks
      ? ReferralOpening.find({ campus: actor.campus, companyKey: key, closedAt: { $exists: false }, closesAt: { $gt: now } }).sort({ createdAt: -1 }).select('title closesAt').limit(10).lean()
      : [],
    Job.find({
      campus: actor.campus,
      isActive: true,
      hiddenAt: { $exists: false },
      org: { $ne: '' },
      $or: [{ closesAt: { $exists: false } }, { closesAt: null }, { closesAt: { $gte: now } }],
    })
      .sort({ createdAt: -1 })
      .select('title org kind closesAt')
      .limit(500)
      .lean(),
    CaseComp.find({
      archivedAt: { $exists: false },
      registrationDeadline: { $gte: now },
      $or: [{ campuses: { $size: 0 } }, { campuses: actor.campus }],
    })
      .select('title host registrationDeadline')
      .limit(500)
      .lean(),
  ]);
  return [
    ...referrals.map((opening) => ({ _id: String(opening._id), title: `Referral: ${opening.title}`, kind: 'opportunity' as const, closesAt: opening.closesAt, href: '/referrals' })),
    ...jobs
      .filter((job) => companyKeyOf(job.org) === key)
      .map((job) => ({ _id: String(job._id), title: job.title, kind: 'opportunity' as const, closesAt: job.closesAt ?? null, href: '/jobs' })),
    ...comps
      .filter((comp) => companyKeyOf(comp.host) === key)
      .map((comp) => ({ _id: String(comp._id), title: comp.title, kind: 'competition' as const, closesAt: comp.registrationDeadline, href: '/comps' })),
  ].slice(0, 6);
});

/** The reader's own processes here. Private, like the pipeline itself. */
const pipeline = source(async ({ actor, key }) => {
  const items = await Application.find({ user: actor.id, companyKey: key })
    .sort({ updatedAt: -1 })
    .select('company role stage track rounds')
    .lean();
  return items.map((item) => ({
    _id: String(item._id),
    company: item.company,
    role: item.role,
    stage: item.stage,
    track: item.track,
    rounds: item.rounds.map(serialiseRound),
  }));
});

const visits = source(async ({ actor, key, now }) => {
  const items = await CompanyVisit.find({
    campus: actor.campus,
    companyKey: key,
    startsAt: { $gte: startOfDay(now) },
    ...(actor.canReadReport ? {} : { audience: { $in: audienceFor(actor.senior) } }),
  })
    .sort({ startsAt: 1 })
    .limit(10)
    .lean();
  return items.map((visit) => serialiseVisit(visit, new Set()));
});

export const COMPANY_SOURCES = { questions, offers, contacts, mentors, opportunities, pipeline, visits };

type Sources = typeof COMPANY_SOURCES;
export type CompanySections = { [K in keyof Sources]: Sources[K] extends CompanySource<infer T> ? T : never };
