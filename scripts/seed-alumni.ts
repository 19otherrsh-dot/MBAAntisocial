import { Types } from 'mongoose';
import { acceptAlum } from '@campus/core/alumni/accept';
import { choose } from '@campus/core/alumni/consent';
import { companyKeyOf } from '@campus/core/company';
import { keepFindable } from '@campus/core/alumni/findable';
import { keysOf } from '@campus/core/alumni/identity';
import type { HelpTopic } from '@campus/core/alumni/topics';
import type { Level } from '@campus/core/alumni/visibility';
import { startOfDay } from '@campus/core/time';
import { institutes } from '@campus/core/institutes/directory';
import AlumniImport, { AlumniImportRow } from '@campus/core/models/AlumniImport';
import AlumniPost from '@campus/core/models/AlumniPost';
import AlumniProfile from '@campus/core/models/AlumniProfile';
import AlumniRecord from '@campus/core/models/AlumniRecord';
import AuditLog, { type AuditAction } from '@campus/core/models/AuditLog';
import Campaign, { MailDelivery, MailSuppression, Segment } from '@campus/core/models/Campaign';
import { AlumniEvent, EventBooking, EventPhoto, type IAlumniEvent } from '@campus/core/models/AlumniEvent';
import Chapter from '@campus/core/models/Chapter';
import { DuesMember, DuesPlan } from '@campus/core/models/Dues';
import Institute from '@campus/core/models/Institute';
import JoinRequest from '@campus/core/models/JoinRequest';
import MentorOffer, { MentorMonth, type IMentorOffer } from '@campus/core/models/MentorOffer';
import MentoringProgramme from '@campus/core/models/MentoringProgramme';
import { BillingProfile, Invoice, Payment, PaymentAccount, Refund } from '@campus/core/models/Payment';
import { CvFile, ReferralOpening, ReferralRequest } from '@campus/core/models/Referral';
import Upload from '@campus/core/models/Upload';
import User from '@campus/core/models/User';
import { clearGiving, seedGiving } from './seed-giving';

/**
 * The alumni side of the demo: two colleges, so it can be seen that nothing
 * crosses between them. Everyone here is invented.
 */
const HERE = 'IIM Ahmedabad';
const THERE = 'IIM Bangalore';
const DAY = 86_400_000;

interface Person {
  name: string;
  email: string;
  gradYear: number;
  employer: string;
  jobTitle: string;
  industry: string;
  city: string;
  phone: string;
  skills: string[];
  helpWith: HelpTopic[];
  about?: string;
  visibility?: Partial<Record<'email' | 'phone' | 'employer', Level>>;
}

const MEMBERS: Person[] = [
  { name: 'Nandini Rao', email: 'nandini@example.com', gradYear: 2015, employer: 'Asian Paints', jobTitle: 'Head of Pricing', industry: 'Consumer goods', city: 'Mumbai', phone: '98200 11111', skills: ['Pricing', 'Brand management'], helpWith: ['career_chat', 'mock_interview'], about: 'Ten years in paints, which is more interesting than it sounds.', visibility: { phone: 'batch' } },
  { name: 'Farhan Ali', email: 'farhan@example.com', gradYear: 2015, employer: 'Razorpay', jobTitle: 'Director, Product', industry: 'Fintech', city: 'Bengaluru', phone: '98200 22222', skills: ['Product', 'Payments'], helpWith: ['career_chat'], visibility: { phone: 'me' } },
  { name: 'Ishaan Gupta', email: 'ishaan@example.com', gradYear: 2018, employer: 'Quiet Capital', jobTitle: 'Principal', industry: 'Private equity', city: 'Pune', phone: '98200 33333', skills: ['Valuation'], helpWith: [], visibility: { phone: 'me', employer: 'me', email: 'me' } },
  { name: 'Lakshmi Menon', email: 'lakshmi@example.com', gradYear: 2021, employer: 'Tata Steel', jobTitle: 'Supply Chain Manager', industry: 'Manufacturing', city: 'Pune', phone: '98200 44444', skills: ['Supply chains', 'Negotiation'], helpWith: ['mock_interview'] },
];

/** On the college's list, and not yet here. */
const NOT_JOINED: Array<[name: string, email: string, gradYear: number, roll: string]> = [
  ['Aditi Joshi', 'aditi@example.com', 2015, 'P15001'], ['Manav Khanna', 'manav@example.com', 2015, 'P15002'], ['Zoya Khan', '', 2018, 'P18001'],
  ['Pranav Desai', 'pranav@example.com', 2018, 'P18002'], ['Ritu Saxena', 'ritu@example.com', 2021, 'P21001'], ['Gautam Pillai', '', 2021, 'P21002'],
];

const staff = (name: string, email: string, campus: string, password: string) =>
  User.create({ name, email, password, campus, batch: 'Staff', year: 2, role: 'alumni_office', leaderboardOptIn: false, onboardedAt: new Date(), emailVerifiedAt: new Date() });

async function member(campus: string, person: Person, password: string) {
  const { name, email, gradYear, employer, jobTitle, industry, city, phone, skills, helpWith, about = '', visibility = {} } = person;
  const user = await User.create({ name, email, password, campus, batch: `${gradYear - 2}`, year: 2, role: 'alumni', leaderboardOptIn: false, onboardedAt: new Date(), emailVerifiedAt: new Date() });
  await acceptAlum({ campus, userId: String(user._id), via: 'link', record: { name, email, gradYear, programme: 'MBA', employer, jobTitle, industry, city, phone } });
  await AlumniProfile.updateOne(
    { campus, user: user._id },
    { $set: { skills, helpWith, about, ...Object.fromEntries(Object.entries(visibility).map(([field, level]) => [`visibility.${field}`, level])) } }
  );
  await keepFindable(String(user._id));
  await choose(String(user._id), campus, 'directory', true, 'join');
  return user;
}

export async function clearAlumni(): Promise<void> {
  const campus = { campus: { $in: [HERE, THERE] } };
  if (await Payment.exists({ ...campus, live: true, offline: { $exists: false } })) throw new Error('This database holds real payments for a demo college. Not clearing it.');
  await Promise.all([
    AlumniRecord.deleteMany(campus), AlumniProfile.deleteMany(campus), AlumniPost.deleteMany(campus), AlumniImport.deleteMany(campus), AlumniImportRow.deleteMany(campus),
    Chapter.deleteMany(campus), JoinRequest.deleteMany(campus), Campaign.deleteMany(campus), MailDelivery.deleteMany(campus), MailSuppression.deleteMany(campus), Segment.deleteMany(campus),
    MentorOffer.deleteMany(campus), MentorMonth.deleteMany(campus), MentoringProgramme.deleteMany(campus), ReferralOpening.deleteMany(campus), ReferralRequest.deleteMany(campus), CvFile.deleteMany(campus),
    AlumniEvent.deleteMany(campus), EventBooking.deleteMany(campus), EventPhoto.deleteMany(campus), DuesPlan.deleteMany(campus), DuesMember.deleteMany(campus), Upload.deleteMany(campus),
    PaymentAccount.deleteMany(campus), BillingProfile.deleteMany(campus), Payment.deleteMany(campus), Refund.deleteMany(campus), Invoice.deleteMany(campus), clearGiving(campus),
  ]);
}

/** Whoever may have an account from an earlier demo, including people who joined during it. */
export const ALUMNI_EMAILS = [...MEMBERS.map((person) => person.email), ...NOT_JOINED.map(([, email]) => email).filter(Boolean), 'vivek@example.com', 'alumni@iima.ac.in', 'alumni@iimb.ac.in', 'leela@example.com'];

export async function seedAlumni(password: string): Promise<void> {
  await Institute.updateMany({ key: { $in: [HERE, THERE] } }, { $set: { 'apps.alumni': true }, $unset: { pilot: 1, cvFormat: 1 } });
  institutes.forget();
  const office = await staff('Alumni Office', 'alumni@iima.ac.in', HERE, password);
  await staff('Alumni Office', 'alumni@iimb.ac.in', THERE, password);

  const people = [];
  for (const person of MEMBERS) people.push(await member(HERE, person, password));
  const leela = await member(THERE, { ...MEMBERS[0], name: 'Leela Thomas', email: 'leela@example.com', city: 'Chennai', about: '' }, password);

  await AlumniRecord.insertMany(NOT_JOINED.map(([name, email, gradYear, rollNumber]) => {
    const fields = { name, email, gradYear, rollNumber, programme: 'MBA' };
    return { ...fields, campus: HERE, keys: keysOf(fields), source: 'manual' };
  }));

  const [pune, fintech] = await Chapter.create([
    { campus: HERE, name: 'Pune', kind: 'city', about: 'First Saturday of the month, somewhere with filter coffee.', createdBy: office._id },
    { campus: HERE, name: 'Fintech', kind: 'industry', about: 'Payments, lending and the people who regulate them.', createdBy: office._id },
  ], { ordered: true });
  const [nandini, farhan, ishaan, lakshmi] = people.map((person) => person._id);
  await AlumniProfile.updateMany({ campus: HERE, user: { $in: [ishaan, lakshmi] } }, { $set: { chapters: [pune._id] } });
  await AlumniProfile.updateOne({ campus: HERE, user: farhan }, { $set: { chapters: [fintech._id] } });

  await seedVisits([[nandini, 200, 3], [farhan, 120, 12], [ishaan, 75, null], [lakshmi, 40, 9]]);

  await AlumniPost.create([
    { campus: HERE, author: office._id, official: true, audience: 'college', text: 'The new library wing opens in January. If you gave a book to the old one, come and see where it went.', likes: [nandini, lakshmi], createdAt: new Date(Date.now() - 3 * DAY) },
    { campus: HERE, author: nandini, audience: 'college', text: 'My team in Mumbai is hiring two pricing analysts. Happy to talk to anyone from the 2024 or 2025 batches before they apply.', likes: [farhan], replies: [{ author: lakshmi, text: 'Sending someone your way.' }], createdAt: new Date(Date.now() - DAY) },
    { campus: HERE, author: farhan, audience: 'batch:2015', text: 'We said we would meet at ten years, and did not. Who is in for a weekend on campus?', createdAt: new Date(Date.now() - 5 * 3_600_000) },
  ], { ordered: true });

  await JoinRequest.create({
    campus: HERE, name: 'Vivek Sood', email: 'vivek@example.com', gradYear: 2015, programme: 'MBA', rollNumber: '', note: 'Section B, ran the quiz club with Farhan.', emailConfirmedAt: new Date(),
  });

  await Chapter.updateOne({ _id: pune._id }, { $set: { leads: [lakshmi] } });
  await Chapter.updateOne({ _id: fintech._id }, { $set: { leads: [farhan] } });
  await seedEvents(office._id, { nandini, farhan, ishaan, lakshmi, pune: pune._id });
  await seedHelp({ nandini, farhan, leela: leela._id });
  await seedGiving(HERE, office, { _id: farhan, name: 'Farhan Ali', email: 'farhan@example.com', gradYear: 2015 });

  // Accepting people writes to the log as it would for real; a demo starts without that noise.
  await AuditLog.collection.deleteMany({ campus: { $in: [HERE, THERE] }, action: 'alumni.joined' satisfies AuditAction, actor: { $in: people.map((person) => new Types.ObjectId(String(person._id))) } });
  await AuditLog.collection.deleteMany({ campus: HERE, action: { $in: ['gift.recorded', 'giving.setup'] satisfies AuditAction[] }, actor: new Types.ObjectId(String(office._id)) });
  console.log(`Created ${people.length} alumni, ${NOT_JOINED.length} people to invite, 2 chapters and an alumni office at each of 2 colleges.`);
}

/** When each of them joined, and how many days later they came again, so the college's report has something to say. */
async function seedVisits(people: ReadonlyArray<[user: Types.ObjectId, joinedAgo: number, backAfter: number | null]>): Promise<void> {
  await AlumniProfile.collection.bulkWrite(people.map(([user, joinedAgo, backAfter]) => {
    const createdAt = new Date(Date.now() - joinedAgo * DAY);
    const first = startOfDay(createdAt);
    const second = backAfter === null ? null : startOfDay(new Date(createdAt.getTime() + backAfter * DAY));
    return { updateOne: { filter: { campus: HERE, user }, update: { $set: { createdAt, visits: { first, last: second ?? first, ...(second ? { second } : {}) } } } } };
  }));
}

/** Something ahead, something tomorrow with people booked, and something past. All free: money needs a Razorpay account. */
async function seedEvents(office: Types.ObjectId, { nandini, farhan, ishaan, lakshmi, pune }: Record<'nandini' | 'farhan' | 'ishaan' | 'lakshmi' | 'pune', Types.ObjectId>): Promise<void> {
  const HOUR = 3_600_000;
  const free = (name: string, who: 'alum' | 'guest', taken = 0) => ({ _id: new Types.ObjectId(), name, who, price: 0, gstRate: 0, limit: 0, taken });
  /** `day` from today, at an hour in India. */
  const at = (day: number, hour: number) => new Date(Math.floor((Date.now() + 5.5 * HOUR) / DAY) * DAY + day * DAY + (hour - 5.5) * HOUR);
  const event = (fields: Partial<IAlumniEvent> & { startsAt: Date }) => ({
    campus: HERE, endsAt: new Date(fields.startsAt.getTime() + 3 * HOUR), closesAt: fields.startsAt, audiences: ['college'], ticketTypes: [free('Alum', 'alum')], capacity: 60, status: 'published' as const, publishedAt: new Date(), createdBy: office, ...fields,
  });
  const coffee = [free('Alum', 'alum', 2), free('Guest', 'guest', 1)];
  const [, saturday, autumn] = await AlumniEvent.create([
    event({
      title: 'An evening with the class of 2015', kind: 'reunion', about: 'Ten years on. Dinner on the lawn, the old photographs, and an argument about who really won the 2014 quiz.', startsAt: at(24, 18),
      venue: 'Main lawn', city: 'Ahmedabad', maxGuests: 2, capacity: 120, ticketTypes: [free('Alum', 'alum'), free('Guest', 'guest')],
    }),
    event({ title: 'Filter coffee, Pune', about: 'The usual table at the back.', startsAt: at(1, 11), venue: 'Vaishali, FC Road', city: 'Pune', chapter: pune, audiences: [`chapter:${String(pune)}`], maxGuests: 1, capacity: 20, ticketTypes: coffee, taken: 3, createdBy: lakshmi }),
    event({ title: 'Autumn talk: pricing in a slow year', kind: 'talk', startsAt: at(-30, 19), venue: 'Louis Kahn Plaza', city: 'Ahmedabad', ticketTypes: [free('Alum', 'alum', 2)], taken: 2 }),
  ], { ordered: true });
  const booked = (of: { _id: Types.ObjectId; ticketTypes: Array<{ _id: Types.ObjectId; name: string }> }, user: Types.ObjectId, name: string, guests: string[] = [], inAt?: Date) => ({
    campus: HERE, event: of._id, user, name, amount: 0, status: 'confirmed' as const, live: true,
    people: [name, ...guests].map((person, i) => ({ name: person, guest: i > 0, type: of.ticketTypes[i > 0 ? 1 : 0]._id, typeName: of.ticketTypes[i > 0 ? 1 : 0].name, price: 0, gstRate: 0, ...(inAt ? { inAt, doorAt: inAt } : {}) })),
  });
  await EventBooking.create([
    booked(saturday, lakshmi, 'Lakshmi Menon'), booked(saturday, ishaan, 'Ishaan Gupta', ['Rhea Gupta']),
    booked(autumn, nandini, 'Nandini Rao', [], autumn.startsAt), booked(autumn, farhan, 'Farhan Ali', [], autumn.startsAt),
  ], { ordered: true });
  await DuesMember.create({ campus: HERE, user: nandini, n: 1, lifetime: true, terms: [{ planName: 'Life', from: at(-400, 10), givenBy: office, note: 'Founding member' }] });
}

/** Two mentors, an opening and a programme already under way, so neither app starts empty. */
async function seedHelp({ nandini, farhan, leela }: Record<'nandini' | 'farhan' | 'leela', Types.ObjectId>): Promise<void> {
  const offer = (fields: Partial<IMentorOffer>) => ({ campus: HERE, active: true, timeZone: 'Asia/Kolkata', companyKeys: (fields.companies ?? []).map(companyKeyOf), ...fields });
  await MentorOffer.create([
    offer({
      user: nandini, formats: ['chat', 'programme'], headline: 'Head of Pricing at Asian Paints', about: 'Pricing, brand roles, and moving between functions without starting again.',
      tracks: ['marketing'], companies: ['Asian Paints'], city: 'Mumbai', hours: [{ day: 2, from: 1140, to: 1260 }, { day: 6, from: 600, to: 720 }], monthlyLimit: 6, meetingLink: 'https://meet.example.com/nandini',
    }),
    offer({
      user: farhan, formats: ['chat'], headline: 'Director, Product at Razorpay', about: 'Breaking into product from anywhere. Bring one product you would change and why.',
      tracks: ['product'], companies: ['Razorpay'], city: 'Bengaluru', hours: [{ day: 4, from: 1200, to: 1290 }], monthlyLimit: 4,
    }),
    offer({ campus: THERE, user: leela, formats: ['chat'], headline: 'Head of Pricing in Chennai', city: 'Chennai', hours: [{ day: 3, from: 1140, to: 1200 }], monthlyLimit: 4 }),
  ], { ordered: true });
  const closesAt = new Date(Date.now() + 21 * DAY);
  await ReferralOpening.create([
    {
      campus: HERE, author: farhan, title: 'Associate Product Manager', company: 'Razorpay', companyKey: companyKeyOf('Razorpay'), track: 'product', location: 'Bengaluru', closesAt, limit: 10,
      description: 'Two seats on the payments team. We look for people who have shipped something, however small, and can say what they would do differently.',
    },
    {
      campus: THERE, author: leela, title: 'Pricing Analyst', company: 'Chennai Paints', companyKey: companyKeyOf('Chennai Paints'), track: 'marketing', location: 'Chennai', closesAt, limit: 5,
      description: 'Good with numbers, and better at explaining them.',
    },
  ], { ordered: true });
  const student = await User.findOne({ email: 'devansh@iima.ac.in', campus: HERE }).select('_id').lean();
  if (!student) return;
  const startedAt = new Date(Date.now() - 20 * DAY);
  await MentoringProgramme.create({
    campus: HERE, mentor: nandini, student: student._id, status: 'active', live: true, months: 3, startedAt, dueAt: new Date(startedAt.getTime() + 91 * DAY), createdAt: new Date(startedAt.getTime() - 2 * DAY),
    message: 'I am moving from engineering to product marketing and nobody around me has done it. You have made that sort of jump twice.',
    goals: [{ text: 'Choose between product and brand by January', doneAt: new Date(Date.now() - 6 * DAY) }, { text: 'Three practice pitches with feedback' }],
    checkIns: [{ note: 'Spoke to two people in brand roles. I like the customer part and not much else, so product it is.', at: new Date(Date.now() - 6 * DAY), reply: 'Good, that is a real answer. Send me your first pitch by Friday.', repliedAt: new Date(Date.now() - 5 * DAY) }],
  });
}
