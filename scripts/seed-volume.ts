/**
 * Fills a college the size of a real one, for the load test. Everyone in it is
 * invented, and it is kept apart from every other college:
 *
 *   npm run seed:volume                  # 20,000 on the list, 5,000 of them members
 *   npm run seed:volume -- 50000         # more
 *   npm run seed:volume -- --remove      # takes it all away again
 *
 * Meant for a staging or test database. It has accounts with a known password,
 * so it refuses to run where people are: a database with other accounts needs
 * `--with-others`, and the college should be removed as soon as the test is done.
 */
import './load-env';
import bcrypt from 'bcryptjs';
import mongoose, { Types, type Model } from 'mongoose';
import { batchOf, gradYearOf } from '@campus/core/alumni/batch';
import { keysOf } from '@campus/core/alumni/identity';
import { institutes } from '@campus/core/institutes/directory';
import connectDB from '@campus/core/mongodb';
import { AlumniEvent, EventBooking } from '@campus/core/models/AlumniEvent';
import AlumniPost from '@campus/core/models/AlumniPost';
import { foundWords } from '@campus/core/alumni/findable';
import AlumniProfile from '@campus/core/models/AlumniProfile';
import AlumniRecord from '@campus/core/models/AlumniRecord';
import Institute from '@campus/core/models/Institute';
import MentoringProgramme from '@campus/core/models/MentoringProgramme';
import LedgerEntry from '@campus/core/models/LedgerEntry';
import StepUp from '@campus/core/models/StepUp';
import MentorOffer from '@campus/core/models/MentorOffer';
import Notification from '@campus/core/models/Notification';
import Post from '@campus/core/models/Post';
import User from '@campus/core/models/User';
import { seal } from '@campus/core/security/secret-box';
import { demoPassword } from './demo-password';
import { LOAD_AUTHENTICATOR, LOAD_CAMPUS as campus, LOAD_DOMAIN, LOAD_PASSWORD } from './load-accounts';

const DAY = 86_400_000;
const FIRST = ['Aarav', 'Diya', 'Kabir', 'Meera', 'Rohan', 'Sara', 'Vikram', 'Anika', 'Farhan', 'Lakshmi', 'Ishaan', 'Zoya', 'Arjun', 'Tara', 'Nikhil', 'Priya'];
const LAST = ['Rao', 'Sharma', 'Khan', 'Menon', 'Gupta', 'Iyer', 'Das', 'Patel', 'Singh', 'Joshi', 'Pillai', 'Bose', 'Kulkarni', 'Fernandes', 'Reddy'];
const CITIES = ['Mumbai', 'Pune', 'Bengaluru', 'Delhi', 'Chennai', 'Kolkata', 'Hyderabad', 'Ahmedabad', 'London', 'Dubai'];
const WORK = [['Tata Steel', 'Manufacturing'], ['Infosys', 'Technology'], ['HDFC Bank', 'Banking'], ['Asian Paints', 'Consumer goods'], ['Zomato', 'Technology'], ['Self-employed', 'Consulting']];

// The same people every time, so two runs can be compared.
let state = 7;
const random = () => ((state = (state * 48271) % 2147483647) / 2147483647);
const pick = <T,>(list: readonly T[]) => list[Math.floor(random() * list.length)];
const ago = (days: number) => new Date(Date.now() - random() * days * DAY);

/** Straight into the collection, with the model filling in what it always would. */
async function insert<T>(model: Model<T>, documents: object[], size = 2_000) {
  for (let i = 0; i < documents.length; i += size) {
    await model.collection.insertMany(documents.slice(i, i + size).map((document) => new model(document).toObject({ depopulate: true })) as never, { ordered: false });
  }
  console.log(`  ${documents.length.toLocaleString('en-IN').padStart(8)} ${model.collection.name}`);
}

async function remove() {
  const users = await User.find({ campus }).distinct('_id');
  await Promise.all([
    ...[AlumniRecord, AlumniProfile, AlumniPost, AlumniEvent, EventBooking, MentorOffer, MentoringProgramme, Post, User].map((model) => (model as Model<unknown>).deleteMany({ campus })),
    // What they leave behind by signing in and being used for the test.
    ...[Notification, LedgerEntry, StepUp].map((model) => (model as Model<unknown>).deleteMany({ user: { $in: users } })), Institute.deleteOne({ key: campus }),
  ]);
}

async function main() {
  const size = Number(process.argv.slice(2).find((arg) => /^\d+$/.test(arg)) ?? 20_000);
  await connectDB();
  await remove();
  institutes.forget();
  if (process.argv.includes('--remove')) return console.log(`${campus} is gone.`);
  if (!process.argv.includes('--with-others') && (await User.exists({ email: { $not: /(@load\.example|@example\.com|@iim[ab]\.ac\.in)$/ } }))) {
    throw new Error('There are other people’s accounts in this database. Use a staging or test database, or add --with-others if you are sure.');
  }

  await Institute.create({ key: campus, name: campus, slug: 'load-test-college', emailDomains: [], apps: { student: true, alumni: true }, plan: 'large' });
  const password = await bcrypt.hash(demoPassword('LOAD_PASSWORD', LOAD_PASSWORD), 12);
  const person = (email: string, name: string, role: 'student' | 'alumni' | 'alumni_office', gradYear: number, createdAt: Date) => {
    const place = { campus, role, batch: batchOf(gradYear, 2), portal: 'management' as const, course: 'MBA', department: '', years: 2, year: 2, senior: true };
    return { _id: new Types.ObjectId(), name, email: `${email}@${LOAD_DOMAIN}`, password, ...place, memberships: [{ ...place, joinedAt: createdAt, ...(role === 'alumni' ? { alumniConfirmedAt: createdAt } : {}) }], emailVerifiedAt: createdAt, onboardedAt: createdAt, honorCodeAcceptedAt: createdAt, createdAt };
  };

  const alumni = Array.from({ length: Math.floor(size / 4) }, (_, i) => person(`alum${i + 1}`, `${pick(FIRST)} ${pick(LAST)}`, 'alumni', 1990 + Math.floor(random() * 35), ago(300)));
  const students = Array.from({ length: 600 }, (_, i) => person(`student${i + 1}`, `${pick(FIRST)} ${pick(LAST)}`, 'student', 2027, ago(300)));
  const office = { ...person('office', 'Alumni Office', 'alumni_office', 2027, ago(300)), twoFactor: { enabledAt: new Date(), secret: seal(LOAD_AUTHENTICATOR), recoveryCodes: [] } };
  await insert(User, [...alumni, ...students, office]);

  const known = (name: string, gradYear: number, email: string) => {
    const [employer, industry] = pick(WORK);
    return { campus, name, gradYear, email, programme: pick(['MBA', 'BCom', 'BTech']), employer, industry, jobTitle: 'Manager', city: pick(CITIES) };
  };
  const members = alumni.map((user) => ({ user, details: known(user.name, gradYearOf(user.batch)!, user.email) }));
  await insert(AlumniProfile, members.map(({ user, details: { email: _email, ...details } }) => {
    const second = random() < 0.4 ? new Date(user.createdAt.getTime() + random() * 40 * DAY) : undefined;
    const last = second && second < new Date() ? new Date(second.getTime() + random() * (Date.now() - second.getTime())) : user.createdAt;
    return { ...details, user: user._id, listed: random() < 0.85, collegeEmail: random() < 0.6, joinedVia: 'link', skills: ['Pricing'], ...foundWords({ ...details, skills: ['Pricing'] }), visits: { first: user.createdAt, ...(second ? { second } : {}), last }, createdAt: user.createdAt };
  }));
  await insert(AlumniRecord, [
    ...members.map(({ user, details }) => ({ ...details, source: 'import', invitedAt: user.createdAt, claimedBy: user._id, claimedAt: user.createdAt })),
    ...Array.from({ length: size - alumni.length }, (_, i) => ({ ...known(`${pick(FIRST)} ${pick(LAST)}`, 1960 + Math.floor(random() * 65), random() < 0.7 ? `list${i}@${LOAD_DOMAIN}` : ''), source: 'import', ...(random() < 0.5 ? { invitedAt: ago(200) } : {}) })),
  ].map((record) => ({ ...record, keys: keysOf({ rollNumber: '', ...record }) })));

  const some = () => pick(alumni)._id;
  await insert(AlumniPost, Array.from({ length: 2_000 }, () => ({ campus, author: some(), text: 'Moving to a new city next month. Who is there, and where should I not live?', audience: random() < 0.7 ? 'college' : `batch:${1990 + Math.floor(random() * 35)}`, likes: Array.from({ length: 5 }, some), replies: Array.from({ length: 3 }, () => ({ author: some(), text: 'Happy to talk, send me a message.' })), createdAt: ago(300) })));
  await insert(Post, Array.from({ length: 2_000 }, () => ({ campus, portal: 'management', audience: 'everyone', author: pick(students)._id, batch: students[0].batch, content: 'Has anyone done the pricing case for this week?', category: 'ask', createdAt: ago(300) })));

  const events = Array.from({ length: 80 }, (_, i) => {
    const startsAt = new Date(Date.now() + (i - 60) * 4 * DAY);
    return { _id: new Types.ObjectId(), campus, title: `Meetup ${i + 1}`, startsAt, endsAt: new Date(startsAt.getTime() + DAY / 8), closesAt: startsAt, audiences: ['college'], ticketTypes: [{ _id: new Types.ObjectId(), name: 'Alum', who: 'alum', price: 0, taken: 50 }], capacity: 200, taken: 50, status: 'published', createdBy: office._id };
  });
  await insert(AlumniEvent, events);
  await insert(EventBooking, events.flatMap((event) => Array.from({ length: 50 }, (_, i) => {
    const user = alumni[(events.indexOf(event) * 50 + i) % alumni.length];
    return { campus, event: event._id, user: user._id, name: user.name, amount: 0, status: 'confirmed', live: true, people: [{ name: user.name, type: event.ticketTypes[0]._id, typeName: 'Alum', price: 0, ...(event.startsAt < new Date() && random() < 0.7 ? { inAt: event.startsAt } : {}) }] };
  })));

  await insert(MentorOffer, alumni.slice(0, 300).map((user) => ({ campus, user: user._id, active: true, formats: ['chat', 'programme'], headline: 'Happy to talk about pricing', tracks: ['marketing'], city: 'Pune', hours: [{ day: 2, from: 1140, to: 1260 }], monthlyLimit: 4 })));
  await insert(MentoringProgramme, Array.from({ length: 1_000 }, (_, i) => {
    const createdAt = ago(300);
    const answeredAt = new Date(createdAt.getTime() + random() * 12 * DAY);
    const answer = answeredAt > new Date() || random() < 0.2 ? { status: 'requested', live: true } : random() < 0.3 ? { status: 'declined', endedAt: answeredAt } : { status: 'active', live: true, startedAt: answeredAt };
    return { campus, mentor: alumni[(i + Math.floor(i / 600)) % 300]._id, student: students[i % 600]._id, months: 2, message: 'I would like to learn how pricing works in practice.', createdAt, ...answer };
  }));
  await insert(Notification, [...alumni.slice(0, 200), ...students.slice(0, 200)].flatMap((user) => Array.from({ length: 40 }, () => ({ user: user._id, kind: 'event', title: 'Something is on tomorrow', createdAt: ago(60) }))));
  console.log(`\n${campus} is ready. Everyone’s password is LOAD_PASSWORD, or the one in scripts/load-accounts.ts if that is not set. Remove it with: npm run seed:volume -- --remove`);
}

main().catch((error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
}).finally(() => mongoose.disconnect());
