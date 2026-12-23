import { Types } from 'mongoose';
import { acceptAlum } from '@campus/core/alumni/accept';
import { choose } from '@campus/core/alumni/consent';
import { keysOf } from '@campus/core/alumni/identity';
import type { HelpTopic } from '@campus/core/alumni/topics';
import type { Level } from '@campus/core/alumni/visibility';
import { institutes } from '@campus/core/institutes/directory';
import AlumniImport, { AlumniImportRow } from '@campus/core/models/AlumniImport';
import AlumniPost from '@campus/core/models/AlumniPost';
import AlumniProfile from '@campus/core/models/AlumniProfile';
import AlumniRecord from '@campus/core/models/AlumniRecord';
import AuditLog, { type AuditAction } from '@campus/core/models/AuditLog';
import Campaign, { MailDelivery, MailSuppression, Segment } from '@campus/core/models/Campaign';
import Chapter from '@campus/core/models/Chapter';
import Institute from '@campus/core/models/Institute';
import JoinRequest from '@campus/core/models/JoinRequest';
import User from '@campus/core/models/User';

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
  await choose(String(user._id), campus, 'directory', true, 'join');
  return user;
}

export async function clearAlumni(): Promise<void> {
  const campus = { campus: { $in: [HERE, THERE] } };
  await Promise.all([
    AlumniRecord.deleteMany(campus), AlumniProfile.deleteMany(campus), AlumniPost.deleteMany(campus), AlumniImport.deleteMany(campus), AlumniImportRow.deleteMany(campus),
    Chapter.deleteMany(campus), JoinRequest.deleteMany(campus), Campaign.deleteMany(campus), MailDelivery.deleteMany(campus), MailSuppression.deleteMany(campus), Segment.deleteMany(campus),
  ]);
}

/** Whoever may have an account from an earlier demo, including people who joined during it. */
export const ALUMNI_EMAILS = [...MEMBERS.map((person) => person.email), ...NOT_JOINED.map(([, email]) => email).filter(Boolean), 'vivek@example.com', 'alumni@iima.ac.in', 'alumni@iimb.ac.in', 'leela@example.com'];

export async function seedAlumni(password: string): Promise<void> {
  await Institute.updateMany({ key: { $in: [HERE, THERE] } }, { $set: { 'apps.alumni': true } });
  institutes.forget();
  const office = await staff('Alumni Office', 'alumni@iima.ac.in', HERE, password);
  await staff('Alumni Office', 'alumni@iimb.ac.in', THERE, password);

  const people = [];
  for (const person of MEMBERS) people.push(await member(HERE, person, password));
  await member(THERE, { ...MEMBERS[0], name: 'Leela Thomas', email: 'leela@example.com', city: 'Chennai', about: '' }, password);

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

  await AlumniPost.create([
    { campus: HERE, author: office._id, official: true, audience: 'college', text: 'The new library wing opens in January. If you gave a book to the old one, come and see where it went.', likes: [nandini, lakshmi], createdAt: new Date(Date.now() - 3 * DAY) },
    { campus: HERE, author: nandini, audience: 'college', text: 'My team in Mumbai is hiring two pricing analysts. Happy to talk to anyone from the 2024 or 2025 batches before they apply.', likes: [farhan], replies: [{ author: lakshmi, text: 'Sending someone your way.' }], createdAt: new Date(Date.now() - DAY) },
    { campus: HERE, author: farhan, audience: 'batch:2015', text: 'We said we would meet at ten years, and did not. Who is in for a weekend on campus?', createdAt: new Date(Date.now() - 5 * 3_600_000) },
  ], { ordered: true });

  await JoinRequest.create({
    campus: HERE, name: 'Vivek Sood', email: 'vivek@example.com', gradYear: 2015, programme: 'MBA', rollNumber: '', note: 'Section B, ran the quiz club with Farhan.', emailConfirmedAt: new Date(),
  });

  // Accepting people writes to the log as it would for real; a demo starts without that noise.
  await AuditLog.collection.deleteMany({ campus: { $in: [HERE, THERE] }, action: 'alumni.joined' satisfies AuditAction, actor: { $in: people.map((person) => new Types.ObjectId(String(person._id))) } });
  console.log(`Created ${people.length} alumni, ${NOT_JOINED.length} people to invite, 2 chapters and an alumni office at each of 2 colleges.`);
}
