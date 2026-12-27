import type { Actor } from '@campus/core/api/handler';
import { APPLICATION_STAGE_META } from '@campus/core/constants';
import { audienceFor } from '@/lib/season/phase';
import Application from '@campus/core/models/Application';
import CompanyVisit from '@campus/core/models/CompanyVisit';
import Contact from '@campus/core/models/Contact';
import InterviewQuestion from '@campus/core/models/InterviewQuestion';
import Offer from '@campus/core/models/Offer';
import { A_MINUTE, remember } from '@campus/core/cache';

export interface CompanyEntry {
  key: string;
  name: string;
  questions: number;
  offers: number;
  /** The reader's own; nobody sees who else is chasing a company. */
  contacts: number;
  tracking: boolean;
  nextVisit: Date | null;
}

type Row = { _id: string; company: string; count: number };

const byCompany = (match: Record<string, unknown>) => [
  { $match: { ...match, companyKey: { $nin: ['', null] } } },
  { $group: { _id: '$companyKey', company: { $first: '$company' }, count: { $sum: 1 } } },
];

/** Every company this campus knows something about, richest first. */
export async function companyDirectory(actor: Actor, now: Date = new Date()): Promise<CompanyEntry[]> {
  const [visits, questions, offers, applications, contacts] = await Promise.all([
    CompanyVisit.find({
      campus: actor.campus,
      startsAt: { $gte: now },
      cancelledAt: { $exists: false },
      ...(actor.canReadReport ? {} : { audience: { $in: audienceFor(actor.senior) } }),
    })
      .sort({ startsAt: 1 })
      .select('company companyKey startsAt')
      .lean(),
    remember(`companies:${actor.campus}:questions`, A_MINUTE, () => InterviewQuestion.aggregate<Row>(byCompany({ campus: actor.campus, hiddenAt: { $exists: false } }))),
    remember(`companies:${actor.campus}:offers`, A_MINUTE, () => Offer.aggregate<Row>(byCompany({ campus: actor.campus }))),
    Application.find({ user: actor.id }).select('company companyKey stage').lean(),
    Contact.find({ owner: actor.id }).select('company companyKey').lean(),
  ]);

  const entries = new Map<string, CompanyEntry>();
  // The first source to name a company decides its spelling, so order matters.
  const entry = (key: string, name: string): CompanyEntry => {
    let found = entries.get(key);
    if (!found) {
      found = { key, name, questions: 0, offers: 0, contacts: 0, tracking: false, nextVisit: null };
      entries.set(key, found);
    }
    return found;
  };

  for (const visit of visits) entry(visit.companyKey, visit.company).nextVisit ??= visit.startsAt;
  for (const row of questions) entry(row._id, row.company).questions = row.count;
  for (const row of offers) entry(row._id, row.company).offers = row.count;
  for (const row of applications) {
    const found = entry(row.companyKey, row.company);
    if (!APPLICATION_STAGE_META[row.stage].closed) found.tracking = true;
  }
  for (const row of contacts) if (row.companyKey) entry(row.companyKey, row.company).contacts += 1;

  return [...entries.values()].sort(
    (a, b) =>
      Number(b.tracking) - Number(a.tracking) ||
      b.questions + b.offers - (a.questions + a.offers) ||
      a.name.localeCompare(b.name)
  );
}
