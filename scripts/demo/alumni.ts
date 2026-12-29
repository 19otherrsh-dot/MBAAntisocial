import { Types } from 'mongoose';
import { batchOf } from '@campus/core/alumni/batch';
import { foundWords } from '@campus/core/alumni/findable';
import { keysOf } from '@campus/core/alumni/identity';
import { companyKeyOf } from '@campus/core/company';
import type { RoleTrack } from '@campus/core/constants';
import { AlumniEvent, EventBooking } from '@campus/core/models/AlumniEvent';
import AlumniImport from '@campus/core/models/AlumniImport';
import AlumniPost from '@campus/core/models/AlumniPost';
import AlumniProfile from '@campus/core/models/AlumniProfile';
import AlumniRecord from '@campus/core/models/AlumniRecord';
import AuditLog, { type AuditAction } from '@campus/core/models/AuditLog';
import Campaign, { Segment } from '@campus/core/models/Campaign';
import Chapter from '@campus/core/models/Chapter';
import ConsentRecord from '@campus/core/models/ConsentRecord';
import { DuesMember, DuesPlan } from '@campus/core/models/Dues';
import InterviewSlot from '@campus/core/models/InterviewSlot';
import JoinRequest from '@campus/core/models/JoinRequest';
import MentoringProgramme from '@campus/core/models/MentoringProgramme';
import MentorOffer from '@campus/core/models/MentorOffer';
import { ReferralOpening, ReferralRequest } from '@campus/core/models/Referral';
import type { PortalId } from '@campus/core/portals';
import type { ReferralStatus } from '@campus/core/referrals/states';
import { holdsFor } from '@campus/core/sessions/times';
import { insert } from '../bulk';
import type { Accounts } from './accounts';
import { ago, at, Chance, CITIES, DAY, DEMO, EMPLOYERS, HOUR, idOf, names, on, toWeekday } from './made-up';
import { NIKHIL, STAFF, type Student } from './people';

/** The alum whose side of things is shown: she has students waiting for an answer, and an opening at work. */
export const MEHER = { name: 'Meher Contractor', email: at('meher'), gradYear: new Date().getFullYear() - 9 };

const PROGRAMMES: ReadonlyArray<{ name: string; portal: PortalId; years: number; share: number; jobs: readonly string[]; employers: readonly string[]; industry: string; tracks: readonly RoleTrack[] }> = [
  { name: 'B.Tech', portal: 'engineering', years: 4, share: 0.44, jobs: ['Software engineer', 'Engineering manager', 'Plant engineer', 'Data scientist', 'Founder'], employers: [...EMPLOYERS.software, ...EMPLOYERS.core], industry: 'Technology', tracks: ['software', 'data_ai'] },
  { name: 'MBA', portal: 'management', years: 2, share: 0.24, jobs: ['Consultant', 'Brand manager', 'Head of sales', 'Investment analyst', 'Chief of staff'], employers: EMPLOYERS.business, industry: 'Business services', tracks: ['consulting', 'finance'] },
  { name: 'B.Com', portal: 'arts', years: 3, share: 0.16, jobs: ['Chartered accountant', 'Branch manager', 'Tax adviser', 'Finance controller'], employers: ['Sahyadri Bank', 'Harbour Capital', 'Saffron Retail'], industry: 'Banking and finance', tracks: ['accounting', 'banking'] },
  { name: 'MBBS', portal: 'medicine', years: 5, share: 0.09, jobs: ['Consultant physician', 'Surgeon', 'Public health officer'], employers: EMPLOYERS.health, industry: 'Healthcare', tracks: ['clinical', 'community_health'] },
  { name: 'BA LLB', portal: 'law', years: 5, share: 0.07, jobs: ['Partner', 'Senior associate', 'In-house counsel'], employers: EMPLOYERS.law, industry: 'Legal services', tracks: ['corporate_law', 'litigation'] },
];
/** Thirty batches, however late in the day the demo is built, so that the figures are the same every year. */
const THIS_YEAR = new Date().getFullYear();
const FIRST_YEAR = THIS_YEAR - 30;
const HOW_MANY = 1_240;

interface Alum { _id: Types.ObjectId; name: string; email: string; gradYear: number; programme: (typeof PROGRAMMES)[number]; employer: string; jobTitle: string; city: string; joinedAt: Date }

/** Everyone the college has on its list, and those of them who have joined. */
async function addPeople(password: string, accounts: Accounts, office: Types.ObjectId, listId: Types.ObjectId): Promise<Alum[]> {
  const chance = new Chance(107);
  const name = names(chance);
  const listed = Array.from({ length: HOW_MANY }, (_, index) => {
    // Batches grew over the years, and the older a batch is, the less is known about it.
    const gradYear = FIRST_YEAR + Math.floor(Math.sqrt(chance.next()) * (THIS_YEAR - FIRST_YEAR));
    const age = (THIS_YEAR - gradYear) / (THIS_YEAR - FIRST_YEAR);
    let share = chance.next();
    const programme = PROGRAMMES.find((entry) => (share -= entry.share) <= 0) ?? PROGRAMMES[0];
    const knowsWork = chance.yes(0.78 - age * 0.3);
    return {
      _id: new Types.ObjectId(), name: name.next().value, email: chance.yes(0.88 - age * 0.35) ? at(`alum${index + 1}`) : '', phone: '', gradYear, programme, rollNumber: `${programme.name.replace(/\W/g, '').toUpperCase()}${String(gradYear).slice(-2)}${String(index + 1).padStart(4, '0')}`,
      employer: knowsWork ? chance.pick(programme.employers) : '', jobTitle: knowsWork ? chance.pick(programme.jobs) : '', city: chance.yes(0.8 - age * 0.25) ? chance.pick(CITIES) : '', willJoin: chance.yes(0.5 - age * 0.18), invited: chance.yes(0.86),
    };
  });
  // Joining came in waves: a few at first, and most after the invitations went out.
  const joined = listed.filter(({ email, willJoin }) => email && willJoin).map((person) => ({ ...person, joinedAt: ago(chance.yes(0.6) ? chance.next() ** 1.4 * 80 + 1 : 80 + chance.next() * 120) }));
  const meher = { ...joined[0], _id: new Types.ObjectId(), ...MEHER, rollNumber: 'BTECH0042', programme: PROGRAMMES[0], employer: 'Bluepeak Labs', jobTitle: 'Engineering manager', city: 'Pune', phone: '', willJoin: true, invited: true, joinedAt: ago(150) };
  const members = [meher, ...joined];

  await insert(AlumniRecord, [meher, ...listed].map((person) => {
    const { _id, name: called, email, phone, rollNumber, gradYear, employer, jobTitle, city } = person;
    const member = members.find((entry) => entry._id === _id);
    const invitedAt = person.invited && email ? ago(chance.between(30, 95)) : undefined;
    const fields = { name: called, email, phone, rollNumber, gradYear, employer, jobTitle, city, programme: person.programme.name, department: '' };
    return { ...fields, _id, campus: DEMO, industry: employer ? person.programme.industry : '', keys: keysOf(fields), source: 'import', importId: listId, createdAt: ago(200), ...(member ? { claimedBy: idOf(email), claimedAt: member.joinedAt, invitedAt: invitedAt ?? member.joinedAt } : invitedAt ? { invitedAt } : {}) };
  }));
  await accounts.add(members.map(({ name: called, email, gradYear, programme, joinedAt }) => {
    const standing = { campus: DEMO, role: 'alumni' as const, batch: batchOf(gradYear, programme.years), portal: programme.portal, course: programme.name, department: '', years: programme.years, year: programme.years, senior: true, alumniConfirmedAt: joinedAt, alumniConfirmedBy: office };
    return { _id: idOf(email), name: called, email, password, ...standing, memberships: [{ ...standing, joinedAt }], createdAt: joinedAt, emailVerifiedAt: joinedAt, onboardedAt: joinedAt, honorCodeAcceptedAt: joinedAt, leaderboardOptIn: false };
  }));
  await insert(AlumniProfile, members.map(({ name: called, email, gradYear, programme, employer, jobTitle, city, joinedAt }) => {
    const age = (Date.now() - joinedAt.getTime()) / DAY;
    // Six in ten come back within the month, and about half of everyone has been here lately.
    const second = age > 2 && chance.yes(0.62) ? new Date(joinedAt.getTime() + Math.min(age - 1, 1 + chance.next() * 24) * DAY) : undefined;
    const last = second ? new Date(second.getTime() + (Date.now() - second.getTime()) * Math.sqrt(chance.next())) : joinedAt;
    const isMeher = email === MEHER.email;
    const about = isMeher ? 'Nine years out, all of them building things that other people have to run at three in the morning. Ask me about first jobs.' : '';
    const shown = { name: called, employer, jobTitle, industry: employer ? programme.industry : '', city, programme: programme.name, department: '', skills: isMeher ? ['Backend', 'Hiring', 'First jobs'] : [], visibility: { email: 'me', phone: 'me', employer: 'alumni' } as const };
    return {
      ...shown, ...foundWords(shown), campus: DEMO, user: idOf(email), gradYear, about, helpWith: isMeher ? ['career_chat', 'mock_interview', 'referral'] : chance.yes(0.4) ? [chance.pick(['career_chat', 'resume_review', 'speaking'] as const)] : [],
      listed: isMeher || chance.yes(0.86), collegeEmail: isMeher || chance.yes(0.74), joinedVia: 'link', visits: { first: joinedAt, ...(second ? { second } : {}), last: isMeher ? ago(0.2) : last }, detailsAt: joinedAt, createdAt: joinedAt,
    };
  }));
  await insert(ConsentRecord, members.slice(0, 40).map(({ email, joinedAt }) => ({ user: idOf(email), campus: DEMO, purpose: 'directory', version: '1', granted: true, source: 'join', createdAt: joinedAt })));
  return members.map(({ name: called, email, gradYear, programme, employer, jobTitle, city, joinedAt }) => ({ _id: idOf(email), name: called, email, gradYear, programme, employer: employer || programme.employers[0], jobTitle: jobTitle || programme.jobs[0], city: city || 'Pune', joinedAt }));
}

const ASKS = [
  'I am in my third year and cannot tell whether I want research or a job. You have done both.', 'Nobody in my family works in this field. I would like to know what an ordinary week looks like.', 'I have two offers to choose from and a month to decide. I think I need someone to argue with.',
  'I want to move from the shop floor to design, and I do not know what to learn first.',
];

const OFFERS = [
  'Happy to talk about how I got here, and what I would skip.', 'I read CVs for a living. Send yours the day before and we will use all fifteen minutes.', 'Ask me what the first year is really like. Nobody told me.', 'Good for a mock, or for deciding between two offers.',
  'I changed fields at thirty. If you are wondering whether you can, that is my subject.',
];
const NOTES = [
  'I built something close to this in my second year, and would like to talk about it.', 'I have read what your team wrote about its move to smaller services. I have questions, and some opinions.', 'I am not the top of my class. I finish things, and I can show you four of them.',
  'I did a summer on exactly this problem, on the other side of it.', 'My project broke in front of two hundred people and I fixed it that evening. I think that is the job.',
];

/** What alumni do for students: asked for, answered, and carried through. Most is answered in time, and a little is not, so the report has something to say. */
async function addHelp(alumni: readonly Alum[], students: readonly Student[]): Promise<void> {
  const chance = new Chance(109);
  const [meher, ...others] = alumni;
  const nikhil = students.find(({ email }) => email === NIKHIL.email)!;
  const mentors = [meher, ...chance.some(others, 41)];
  await insert(MentorOffer, mentors.map(({ _id, programme, employer, jobTitle, city }, index) => ({
    campus: DEMO, user: _id, active: true, formats: index % 3 ? ['chat', 'programme'] : ['chat'], headline: `${jobTitle} at ${employer}`, about: index ? OFFERS[index % OFFERS.length] : 'I hire for a team of twelve. Bring a project you can explain, and one thing you are stuck on.',
    tracks: [...programme.tracks], companies: [employer], companyKeys: [companyKeyOf(employer)], city, hours: [{ day: 1 + (index % 6), from: 1_140, to: 1_260 }, ...(index % 2 ? [] : [{ day: 6, from: 600, to: 720 }])], timeZone: 'Asia/Kolkata', monthlyLimit: 4, meetingLink: 'https://meet.example.com/demo-alum', createdAt: ago(120),
  })));

  const askers = chance.some(students.filter((student) => student !== nikhil), 70);
  const programme = (mentor: Alum, student: Student, createdAt: Date, more: object) => ({ campus: DEMO, mentor: mentor._id, student: student._id, months: 3, message: chance.pick(ASKS), createdAt, ...more });
  const programmes = askers.slice(0, 44).map((student, index) => {
    const createdAt = ago(9 + index * 3.4);
    const answeredAt = new Date(createdAt.getTime() + (chance.yes(0.86) ? 0.4 + chance.next() * 5 : 8 + chance.next() * 1) * DAY);
    const mentor = mentors[1 + (index % (mentors.length - 1))];
    if (index % 9 === 4) return programme(mentor, student, createdAt, { status: 'declined', endedAt: answeredAt });
    if (index === 2) return programme(mentor, student, createdAt, { status: 'requested', live: true });
    const goals = [{ text: 'Three companies I would be glad to work for', doneAt: answeredAt }, { text: 'One mock a month' }];
    return createdAt < ago(110) ? programme(mentor, student, createdAt, { status: 'ended', startedAt: answeredAt, endedAt: ago(6), goals, reviews: { student: { score: chance.between(4, 5), comment: 'I know what I am aiming at now.', at: ago(6) } } }) : programme(mentor, student, createdAt, { status: 'active', live: true, startedAt: answeredAt, dueAt: new Date(answeredAt.getTime() + 91 * DAY), goals });
  });
  const startedAt = ago(33);
  await insert(MentoringProgramme, [
    ...programmes,
    programme(meher, nikhil, ago(35), {
      status: 'active', live: true, startedAt, dueAt: new Date(startedAt.getTime() + 91 * DAY), message: 'I want to do backend work and have only ever built things for class. You hire for exactly that.', goals: [{ text: 'One project that strangers use', doneAt: ago(10) }, { text: 'Two mock technical rounds' }],
      checkIns: [{ note: 'The mess menu went out to the whole campus. It fell over at eight on the first morning, and I know why now.', at: ago(10), reply: 'That is the best thing that could have happened to it. Write down what broke and how you found it: that is your interview answer.', repliedAt: ago(9) }],
    }),
    // Waiting for Meher right now.
    ...askers.slice(44, 46).map((student, index) => programme(meher, student, ago(1 + index * 2), { status: 'requested', live: true })),
  ]);

  const chats = askers.slice(46).flatMap((student, index) => [0, 1].map((half) => {
    const startAt = on(-(3 + index * 3 + half * 41), 19 + half);
    return { mentor: mentors[1 + ((index + half * 7) % (mentors.length - 1))]._id, campus: DEMO, origin: 'office_hours', sessionType: 'career_chat', startAt, endAt: new Date(startAt.getTime() + 15 * 60_000), status: 'completed', bookedBy: student._id, bookedAt: new Date(startAt.getTime() - 2 * DAY), completedAt: new Date(startAt.getTime() + HOUR / 4), notes: '', meetingLink: 'https://meet.example.com/demo-alum' };
  }));
  // Meher's next one: the coming Monday at seven, inside the hours she gives.
  const next = on(toWeekday(1), 19);
  const ends = new Date(next.getTime() + 15 * 60_000);
  await insert(InterviewSlot, [...chats, {
    mentor: meher._id, campus: DEMO, origin: 'office_hours', sessionType: 'career_chat', startAt: next, endAt: ends, holds: holdsFor(next, ends), status: 'booked', bookedBy: askers[50]._id, bookedAt: ago(0.5), notes: '', meetingLink: 'https://meet.example.com/demo-alum',
    bookingNote: 'Two offers, one week to decide. One is close to home and the other is the work I want.',
  }]);

  const openings = [meher, ...others.filter(({ programme }) => programme.portal === 'engineering').slice(0, 2), ...others.filter(({ programme }) => programme.portal === 'management').slice(0, 2)].map((author, index) => ({
    _id: new Types.ObjectId(), campus: DEMO, author: author._id, title: ['Backend engineer, first job', 'Graduate engineer trainee', 'Data analyst', 'Associate, strategy', 'Management trainee'][index], company: author.employer, companyKey: companyKeyOf(author.employer), track: author.programme.tracks[index % 2], location: author.city,
    description: index ? 'A small team that teaches. We care more about what you have finished than what you have started.' : 'Two seats on my own team. Show us one thing you built, and tell us what you would do differently now.', closesAt: on(12 + index * 4, 23, 59), limit: 12, asked: 0, createdAt: ago(20),
  }));
  const path: readonly ReferralStatus[][] = [['asked'], ['asked', 'accepted', 'referred'], ['asked', 'accepted', 'referred', 'interviewing'], ['asked', 'accepted', 'referred', 'interviewing', 'offer'], ['asked', 'declined'], ['asked', 'accepted', 'referred', 'not_selected']];
  const requests = openings.flatMap((opening, which) => chance.some(askers, which ? 5 : 6).map((student, index) => {
    const steps = which === 0 && index < 3 ? path[0] : path[1 + ((index + which) % 5)];
    const createdAt = ago(steps.length === 1 ? 1 + index : 10 + index * 2);
    const history = steps.map((status, step) => ({ status, by: status === 'asked' ? student._id : opening.author, note: '', at: new Date(createdAt.getTime() + step * 1.6 * DAY) }));
    const referred = history.find(({ status }) => status === 'referred');
    return { campus: DEMO, opening: opening._id, author: opening.author, student: student._id, note: NOTES[(index + which) % NOTES.length], status: steps.at(-1)!, history, createdAt, ...(referred ? { referredAt: referred.at } : {}) };
  }));
  await insert(ReferralOpening, openings.map((opening) => ({ ...opening, asked: requests.filter((request) => request.opening === opening._id).length })));
  await insert(ReferralRequest, requests);
}

/** Dinners and talks: some over, with who came, and some ahead. */
async function addEvents(alumni: readonly Alum[], office: Types.ObjectId, pune: Types.ObjectId): Promise<void> {
  const chance = new Chance(113);
  const ticket = (name: string, who: 'alum' | 'guest') => ({ _id: new Types.ObjectId(), name, who, price: 0, gstRate: 0, limit: 0, taken: 0 });
  const plan: ReadonlyArray<[title: string, kind: 'reunion' | 'meetup' | 'talk', days: number, hour: number, venue: string, city: string, coming: number, capacity: number, about: string]> = [
    ['The ten-year dinner', 'reunion', toWeekday(6, 20), 19, 'Main lawn', 'Pune', 64, 150, 'Ten years on. Dinner on the lawn, the old photographs, and an argument about who really won the quiz.'], ['Filter coffee, Pune', 'meetup', toWeekday(6, 3), 11, 'The usual table', 'Pune', 14, 30, 'A Saturday, and the table at the back. No agenda.'],
    ['Talk: what I look for when I hire', 'talk', 11, 18, 'Main auditorium', 'Pune', 38, 200, 'Four alumni who hire, and an hour of questions from final years.'], ['Alumni day', 'reunion', toWeekday(6, -24), 10, 'Main lawn', 'Pune', 118, 300, 'Every batch, one lawn.'],
    ['Doctors’ evening', 'meetup', -41, 18, 'Medical block', 'Pune', 32, 60, 'For everyone who has ever slept in the on-call room.'], ['Talk: leaving a good job', 'talk', -58, 19, 'Seminar hall 4', 'Pune', 47, 120, 'Three founders, and the one who went back.'], ['Bengaluru, one evening', 'meetup', -80, 19, 'A rooftop in Indiranagar', 'Bengaluru', 41, 60, ''],
  ];
  const events = plan.map(([title, kind, days, hour, venue, city, , capacity, about]) => {
    const startsAt = on(days, hour);
    return { _id: new Types.ObjectId(), campus: DEMO, title, kind, about, startsAt, endsAt: new Date(startsAt.getTime() + 3 * HOUR), closesAt: startsAt, venue, city, audiences: ['college'], ticketTypes: [ticket('Alum', 'alum'), ticket('Guest', 'guest')], maxGuests: 1, capacity, taken: 0, status: 'published', publishedAt: new Date(Math.min(Date.now(), startsAt.getTime() - 20 * DAY)), createdBy: office, ...(title.startsWith('Filter') ? { chapter: pune } : {}) };
  });
  const bookings = events.flatMap((event, index) => chance.some(alumni, plan[index][6]).map(({ _id, name }) => {
    const came = event.startsAt < new Date() && chance.yes(0.82) ? { inAt: event.startsAt, doorAt: event.startsAt } : {};
    const guest = chance.yes(0.24) ? [{ name: 'Guest', guest: true, type: event.ticketTypes[1]._id, typeName: 'Guest', price: 0, ...came }] : [];
    event.ticketTypes[0].taken += 1;
    event.ticketTypes[1].taken += guest.length;
    event.taken += 1 + guest.length;
    return { campus: DEMO, event: event._id, user: _id, name, amount: 0, status: 'confirmed', live: true, people: [{ name, type: event.ticketTypes[0]._id, typeName: 'Alum', price: 0, ...came }, ...guest], createdAt: new Date(Math.min(Date.now() - HOUR, event.startsAt.getTime() - 9 * DAY)) };
  }));
  await insert(AlumniEvent, events);
  await insert(EventBooking, bookings);
}

async function addNews(alumni: readonly Alum[], office: Types.ObjectId): Promise<void> {
  const chance = new Chance(127);
  const [meher] = alumni;
  const some = (count: number) => chance.some(alumni, count).map(({ _id }) => _id);
  const post = (author: Types.ObjectId, text: string, hours: number, likes: number, replies: readonly string[] = [], more: object = {}) => ({
    campus: DEMO, author, text, audience: 'college', likes: some(likes), replies: replies.map((reply) => ({ author: some(1)[0], text: reply, createdAt: new Date(Date.now() - (hours - 1) * HOUR) })), createdAt: new Date(Date.now() - hours * HOUR), ...more,
  });
  await insert(AlumniPost, [
    post(meher._id, 'We have two seats on my team for people straight out of college. I would rather they went to someone from here. It is under Openings, and I read every one.', 5, 41, ['Sent it to my cousin in final year.', 'You did the same for me. I still work there.']),
    post(office, 'Alumni day brought back a hundred and eighteen of you, and nine who came for lunch and stayed until dark. The next one is the ten-year dinner.', 52, 73, ['Best Sunday of the year.'], { official: true }),
    post(some(1)[0], 'Moving to Hyderabad next month and I know nobody. Who is there, and where should I not live?', 28, 12, ['Six of us have dinner on the last Friday. You are coming.', 'Not near the flyover.']),
    post(some(1)[0], 'Forty final years joined the hiring talk last night, and stayed an hour after it ended. If you have ever said you would like to help and did not know how: this. One evening.', 74, 58),
    post(some(1)[0], 'Does anyone have the photograph from the 2009 cricket final? I have been telling my children I caught it.', 120, 36, ['I have it. You dropped it.']),
    post(office, 'The reading room now stays open all night in exam weeks, which more than thirty of you paid for. The first night, every seat was taken by ten.', 190, 91, [], { official: true }),
  ]);
}

/** What the office itself has done, so that it opens on work in progress and not on a blank page. */
async function addOfficeWork(alumni: readonly Alum[], office: Types.ObjectId, listId: Types.ObjectId): Promise<void> {
  const chance = new Chance(131);
  await insert(AlumniImport, [{ _id: listId, campus: DEMO, fileName: 'alumni-list-from-the-registrar.xlsx', headers: ['Name', 'Email', 'Batch', 'Course', 'Employer', 'City'], rowCount: HOW_MANY + 46, mapping: {}, status: 'done', counts: { new: HOW_MANY, update: 0, same: 0, repeat: 31, problem: 15 }, withNotes: 15, createdBy: office, createdByName: STAFF.alumni.name, finishedAt: ago(200), createdAt: ago(200) }]);
  const email = (kind: string, subject: string, body: string, audienceLabel: string, days: number, sent: number, skipped: number) => ({ campus: DEMO, kind, subject, body, criteria: {}, audienceLabel, status: 'sent', counts: { sent, skipped, failed: 0, bounced: Math.round(sent / 60), complained: 0 }, createdBy: office, createdByName: STAFF.alumni.name, finishedAt: ago(days), createdAt: ago(days) });
  await insert(Campaign, [
    email('invite', 'Your college has saved you a place', 'Hello {first name},\n\nWe have finally put everyone in one place. Yours is ready, and takes a minute to claim.', `Graduated ${THIS_YEAR - 10} to ${THIS_YEAR}`, 88, 462, 21), email('invite', 'Come back, it has been a while', 'Hello {first name},\n\nYour batch is already arguing about the 2004 cricket final. Come and settle it.', `Graduated ${FIRST_YEAR} to ${THIS_YEAR - 11}`, 61, 318, 37),
    email('news', 'Alumni day, in pictures', 'Hello {first name},\n\nThank you for coming, and if you could not, here is what you missed.', 'Everyone', 24, 301, 12),
  ]);
  await insert(Segment, [{ campus: DEMO, name: 'Ten years this year', criteria: { gradFrom: THIS_YEAR - 10, gradTo: THIS_YEAR - 10 }, createdBy: office, createdAt: ago(40) }, { campus: DEMO, name: 'In Bengaluru', criteria: { city: 'Bengaluru' }, createdBy: office, createdAt: ago(35) }]);
  const asked = (name: string, gradYear: number, programme: string, note: string, days: number) => ({ campus: DEMO, name, email: at(name.toLowerCase().replace(/\W+/g, '.')), gradYear, programme, note, emailConfirmedAt: ago(days), createdAt: ago(days) });
  await insert(JoinRequest, [
    asked('Vivek Sood', THIS_YEAR - 12, 'B.Tech', 'Hostel 4, ran the quiz club for two years.', 2), asked('Lakshmi Narayan', THIS_YEAR - 21, 'MBBS', 'I was in the second batch. My roll number is long gone.', 1), asked('Dilip Bora', THIS_YEAR - 6, 'MBA', 'Section B. Meher will remember me.', 0.3),
  ]);

  const life = { _id: new Types.ObjectId(), campus: DEMO, name: 'Life membership', kind: 'lifetime', about: 'Once, and it is done. The library, the guest house, and the alumni card.', price: 500_000, gstRate: 0, createdAt: ago(180) };
  const yearly = { _id: new Types.ObjectId(), campus: DEMO, name: 'Yearly membership', kind: 'yearly', about: 'A year of the library and the guest house.', price: 100_000, gstRate: 0, createdAt: ago(180) };
  await insert(DuesPlan, [life, yearly]);
  await insert(DuesMember, [alumni[0], ...chance.some(alumni.slice(1), 74)].map(({ _id }, index) => {
    const lifetime = index % 3 === 0;
    const from = ago(chance.between(10, 170));
    const to = new Date(from.getTime() + 365 * DAY);
    const plan = lifetime ? life : yearly;
    return { campus: DEMO, user: _id, n: index + 1, lifetime, ...(lifetime ? {} : { endsAt: to }), terms: [{ plan: plan._id, planName: plan.name, from, ...(lifetime ? {} : { to }), givenBy: office, note: 'Paid by bank transfer' }], createdAt: from };
  }));

  const did = (days: number, action: AuditAction, type: string, label: string, detail: object = {}) => ({ actor: office, actorName: STAFF.alumni.name, actorRole: STAFF.alumni.role, campus: DEMO, action, targetType: type, targetLabel: label, detail, createdAt: ago(days) });
  await insert(AuditLog, [
    did(200, 'records.imported', 'import', 'alumni-list-from-the-registrar.xlsx', { added: HOW_MANY }), did(180, 'plan.created', 'plan', 'Life membership'), did(88, 'email.sent', 'campaign', 'Your college has saved you a place', { kind: 'invite' }), did(61, 'email.sent', 'campaign', 'Come back, it has been a while', { kind: 'invite' }),
    did(46, 'event.published', 'event', 'Alumni day'), did(24, 'email.sent', 'campaign', 'Alumni day, in pictures', { kind: 'news' }), did(14, 'event.published', 'event', 'The ten-year dinner'), did(8, 'request.approved', 'request', 'Farida Khan'), did(3, 'chapter.lead_added', 'chapter', 'Pune'),
  ]);
}

export async function addAlumni(password: string, accounts: Accounts, office: Types.ObjectId, students: readonly Student[]): Promise<Alum[]> {
  const listId = new Types.ObjectId();
  const alumni = await addPeople(password, accounts, office, listId);
  const [meher] = alumni;
  const chapter = (name: string, kind: 'city' | 'industry', about: string, leads: Types.ObjectId[] = []) => ({ _id: new Types.ObjectId(), campus: DEMO, name, kind, about, leads, createdBy: office, createdAt: ago(140) });
  const chapters = [chapter('Pune', 'city', 'One Saturday a month, somewhere with filter coffee.', [meher._id]), chapter('Bengaluru', 'city', 'Dinners, and lifts from the airport.'), chapter('Doctors', 'industry', 'For whoever is awake at that hour anyway.'), chapter('Founders', 'industry', 'People who left good jobs, and the ones who went back.')];
  await insert(Chapter, chapters);
  const [pune, bengaluru, doctors] = chapters;
  const inIt = (where: (alum: Alum) => boolean) => alumni.filter(where).map(({ _id }) => _id);
  await AlumniProfile.bulkWrite([
    [pune, inIt(({ city }) => city === 'Pune')], [bengaluru, inIt(({ city }) => city === 'Bengaluru')], [doctors, inIt(({ programme }) => programme.portal === 'medicine')],
  ].map(([where, people]) => ({ updateMany: { filter: { campus: DEMO, user: { $in: people as Types.ObjectId[] } }, update: { $addToSet: { chapters: (where as typeof pune)._id } } } })));
  await Promise.all([addHelp(alumni, students), addEvents(alumni, office, pune._id), addNews(alumni, office), addOfficeWork(alumni, office, listId)]);
  return alumni;
}
