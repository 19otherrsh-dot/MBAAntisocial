import type { QueryFilter } from 'mongoose';
import { APPS } from '../apps';
import { CANCELLATION_NOTICE_HOURS, type RoleTrack, type UserRole } from '../constants';
import { companyKeyOf } from '../company';
import { membershipAt, membersOf } from '../membership/access';
import AlumniProfile from '../models/AlumniProfile';
import Application from '../models/Application';
import MentorOffer, { type IMentorOffer } from '../models/MentorOffer';
import User, { averageRating } from '../models/User';
import { helpGivenBy, type HelpGiven } from '../reputation/help';
import { apartFrom, areApart } from '../safety/blocks';
import { nextMonthStart, requestsThisMonth } from '../sessions/allowance';
import { ApiError } from '../api/errors';
import type { Actor } from '../api/handler';
import type { Format } from './formats';
import { matchOf, type Wants } from './matching';

/** Who may ask. Staff have other ways of reaching their alumni. */
const ASKING: readonly UserRole[] = ['student', 'mentor', 'moderator'];
export const mayAsk = (role: UserRole): boolean => ASKING.includes(role);
export function assertMayAsk(actor: Pick<Actor, 'role'>): void {
  if (!mayAsk(actor.role)) throw ApiError.forbidden('This is for students.');
}

export interface MentorCard {
  _id: string;
  name: string;
  image: string;
  /** "MBA, class of 2019". */
  from: string;
  headline: string;
  about: string;
  tracks: RoleTrack[];
  companies: string[];
  city: string;
  formats: Format[];
  /** Whether they can take another request this month; when not, the day they can. */
  open: boolean;
  opensAt: Date | null;
  rating: number | null;
  help: HelpGiven;
  /** Why they are near the top. */
  reasons: string[];
}

/** People at the college who may be shown to its students as mentors: in good standing, and confirmed as alumni. */
async function mentorsIn(campus: string, ids: readonly unknown[]) {
  const people = await User.find({ _id: { $in: ids as string[] }, ...membersOf(campus, { role: { $in: APPS.alumni.roles }, active: true }) })
    .select('name image campus batch portal course department years year senior role memberships mentorRating alumniConfirmedAt createdAt')
    .lean();
  return people.filter((person) => {
    const membership = membershipAt(person, campus);
    return membership && (membership.role !== 'alumni' || membership.alumniConfirmedAt);
  });
}

async function wantsOf(userId: string, asked: { track?: RoleTrack; company?: string; city?: string }): Promise<Wants> {
  const applications = await Application.find({ user: userId }).select('company companyKey track').limit(200).lean();
  const companies = new Map(applications.map((item) => [item.companyKey ?? companyKeyOf(item.company), item.company]));
  if (asked.company) companies.set(companyKeyOf(asked.company), asked.company);
  return {
    tracks: asked.track ? [asked.track] : [...new Set(applications.map((item) => item.track))],
    companies, city: asked.city ?? '',
  };
}

export interface MentorSearch {
  q?: string;
  track?: RoleTrack;
  company?: string;
  city?: string;
  format?: Format;
  page: number;
}
const PAGE = 24;
const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Mentors at the student's college, the best suited first. What they ask for
 * narrows the list; what their pipeline shows only orders it.
 */
export async function findMentors(student: { id: string; campus: string }, search: MentorSearch) {
  const filter: QueryFilter<IMentorOffer> = { campus: student.campus, active: true, user: { $nin: [student.id, ...(await apartFrom(student.id))] } };
  if (search.track) filter.tracks = search.track;
  if (search.format) filter.formats = search.format;
  if (search.company) filter.companyKeys = companyKeyOf(search.company);
  if (search.city) filter.city = new RegExp(`^${escaped(search.city)}$`, 'i');

  // A college has hundreds of mentors at most, so they are ranked here rather than in the database.
  const offers = await MentorOffer.find(filter).limit(2000).lean<IMentorOffer[]>();
  const [people, used, wants] = await Promise.all([
    mentorsIn(student.campus, offers.map((offer) => offer.user)),
    requestsThisMonth(student.campus, offers.map((offer) => offer.user)),
    wantsOf(student.id, search),
  ]);
  const byId = new Map(people.map((person) => [String(person._id), person]));
  const needle = search.q?.trim().toLowerCase();
  const found = offers.flatMap((offer) => {
    const person = byId.get(String(offer.user));
    if (!person) return [];
    if (needle && ![person.name, offer.headline, offer.city, ...offer.companies].some((text) => text.toLowerCase().includes(needle))) return [];
    return [{ offer, person, open: (used.get(String(offer.user)) ?? 0) < offer.monthlyLimit, ...matchOf(wants, offer) }];
  });
  found.sort((a, b) => Number(b.open) - Number(a.open) || b.score - a.score || a.person.name.localeCompare(b.person.name));

  const shown = found.slice((search.page - 1) * PAGE, search.page * PAGE);
  return { mentors: await cards(student.campus, shown), total: found.length, hasMore: found.length > search.page * PAGE };
}

type Found = { offer: IMentorOffer; person: Awaited<ReturnType<typeof mentorsIn>>[number]; open: boolean; reasons: string[] };

async function cards(campus: string, found: readonly Found[]): Promise<MentorCard[]> {
  const ids = found.map(({ person }) => person._id);
  const [profiles, help] = await Promise.all([
    AlumniProfile.find({ campus, user: { $in: ids } }).select('user programme gradYear').lean(),
    helpGivenBy(campus, ids.map(String)),
  ]);
  const profileOf = new Map(profiles.map((profile) => [String(profile.user), profile]));
  return found.map(({ offer, person, open, reasons }) => {
    const id = String(person._id);
    const profile = profileOf.get(id);
    return {
      _id: id, name: person.name, image: person.image ?? '',
      from: profile ? [profile.programme, `class of ${profile.gradYear}`].filter(Boolean).join(', ') : '',
      headline: offer.headline, about: offer.about, tracks: offer.tracks, companies: offer.companies, city: offer.city, formats: offer.formats,
      open, opensAt: open ? null : nextMonthStart(), rating: averageRating(person.mentorRating), help: help.get(id)!, reasons,
    };
  });
}

/** One mentor's offer, as long as this student may use it. `ongoing` is for a programme already under way. */
export async function mentorFor({ id, campus }: { id: string; campus: string }, mentorId: string, { ongoing = false } = {}) {
  const offer = (await areApart(id, mentorId)) ? null : await MentorOffer.findOne({ campus, user: mentorId, ...(ongoing ? {} : { active: true }) }).lean<IMentorOffer>();
  const [person] = offer ? await mentorsIn(campus, [offer.user]) : [];
  if (!offer || !person) throw ApiError.notFound('They are not taking requests right now.');
  return { offer, person };
}

/** Nobody is booked with less warning than they would need to cancel. */
export const LEAD_MS = CANCELLATION_NOTICE_HOURS * 3_600_000;
