import { Types } from 'mongoose';
import { STARTER_BY_ID } from '@campus/core/cards/starters';
import { companyKeyOf } from '@campus/core/company';
import { POINT_RULES, type ApplicationStage, type PointAction, type RoleTrack, type RoundType, type SessionType } from '@campus/core/constants';
import type { CvEntry, CvSection } from '@campus/core/cv/content';
import Application from '@campus/core/models/Application';
import CompanyVisit from '@campus/core/models/CompanyVisit';
import Cv from '@campus/core/models/Cv';
import { Card, CardMemory, Deck, DeckStudy } from '@campus/core/models/Flashcard';
import InterviewQuestion from '@campus/core/models/InterviewQuestion';
import InterviewSlot from '@campus/core/models/InterviewSlot';
import LedgerEntry from '@campus/core/models/LedgerEntry';
import Offer from '@campus/core/models/Offer';
import PlacementSeason from '@campus/core/models/PlacementSeason';
import { PracticeGroup, PracticeRating } from '@campus/core/models/Practice';
import ReadinessSnapshot from '@campus/core/models/ReadinessSnapshot';
import User from '@campus/core/models/User';
import type { PortalId } from '@campus/core/portals';
import { KIND_META } from '@campus/core/practice/kinds';
import { TOPIC_BY_ID } from '@campus/core/practice/topics';
import { dayKey } from '@campus/core/time';
import { buildReadiness } from '../../apps/student/src/lib/readiness/report';
import { insert } from '../bulk';
import { ago, Chance, DAY, DEMO, EMPLOYERS, HOUR, on } from './made-up';
import { FARAH, NIKHIL, WORK, type Student } from './people';

const TRACKS: Record<PortalId, readonly RoleTrack[]> = {
  // Written more than once where more people want it.
  engineering: ['software', 'software', 'software', 'data_ai', 'data_ai', 'core_engineering', 'core_engineering', 'electronics'], management: ['consulting', 'consulting', 'finance', 'finance', 'marketing'], arts: ['accounting', 'accounting', 'banking'],
  medicine: ['clinical', 'clinical', 'community_health'], law: ['corporate_law', 'corporate_law', 'litigation'], general: ['design'],
};
const ROLES: Partial<Record<RoleTrack, string>> = {
  software: 'Software engineer', data_ai: 'Data analyst', core_engineering: 'Graduate engineer trainee', electronics: 'Embedded engineer', consulting: 'Associate consultant', finance: 'Analyst, credit', marketing: 'Management trainee, sales',
  operations: 'Operations associate', accounting: 'Accounts associate', banking: 'Probationary officer', clinical: 'Clinical fellow', community_health: 'Public health associate', corporate_law: 'Associate', litigation: 'Junior', design: 'Product designer',
};
const PRACTICE: Record<PortalId, SessionType> = { engineering: 'technical_interview', management: 'mock_interview', arts: 'mock_interview', medicine: 'viva', law: 'moot', general: 'mock_interview' };

/** Those who are ready, those who have begun, and those who have not: each step someone has done, decided once. */
interface Steps { cv: boolean; targets: boolean; mock: boolean; group: boolean; revise: boolean }
function stepsOf(student: Student, chance: Chance): Steps {
  const lift = student.keen * 0.95 + (student.senior ? 0.2 : -0.04);
  return { cv: chance.yes(lift + 0.06), targets: chance.yes(lift), mock: chance.yes(lift - (student.senior ? 0.05 : 0.12)), group: chance.yes(lift - 0.06), revise: chance.yes(lift - 0.12) };
}

export async function addPlacements(students: readonly Student[], placement: Types.ObjectId): Promise<void> {
  const chance = new Chance(53);
  const nikhil = students.find(({ email }) => email === NIKHIL.email)!;
  const farah = students.find(({ email }) => email === FARAH.email)!;
  // Nikhil is one step short, so that what is left to do is there to be seen.
  const all = students.map((student) => ({ student, steps: student === nikhil ? { cv: true, targets: true, mock: true, group: false, revise: false } : stepsOf(student, chance) }));
  const who = (step: keyof Steps) => all.filter(({ steps }) => steps[step]).map(({ student }) => student);
  await addSeason(placement);
  await Promise.all([
    addSessions(who('mock').filter((student) => student !== nikhil), students, nikhil, farah), addApplications(who('targets').filter((student) => student !== nikhil), nikhil), addCvs(who('cv')), addGroups(who('group'), nikhil),
    addCards(who('revise'), nikhil), addQuestions(students, nikhil), addOffers(),
  ]);
  await addHistory();
}

async function addSeason(placement: Types.ObjectId): Promise<void> {
  const year = new Date().getFullYear();
  await PlacementSeason.create({ campus: DEMO, name: `Placements ${year}-${String(year + 1).slice(-2)}`, startsAt: on(-12, 0), endsAt: on(40, 23, 59), audience: 'all', setBy: placement });
  const visits: Array<[company: string, kind: 'talk' | 'test' | 'interviews', days: number, hour: number, venue: string, note: string]> = [
    ['Kaveri Software', 'interviews', -6, 9, 'Placement block', 'Eleven were called.'], ['Sahyadri Bank', 'talk', -3, 17, 'Main auditorium', ''], ['Monsoon Foods', 'test', -1, 10, 'Computer lab 2', ''],
    ['Bluepeak Labs', 'talk', 1, 17, 'Main auditorium', 'Bring questions about the Pune office.'], ['Aravali Motors', 'test', 2, 10, 'Computer lab 2', 'Ninety minutes. Laptops are provided.'], ['Bluepeak Consulting', 'talk', 3, 18, 'Seminar hall 4', ''],
    ['Bluepeak Labs', 'interviews', 5, 9, 'Placement block', 'The shortlist goes up the evening before.'], ['Banyan Hospitals', 'talk', 7, 16, 'Medical block, room 12', 'Interns and final years.'], ['Harbour Legal', 'interviews', 9, 10, 'Moot court', ''],
  ];
  // Not in bulk: a hook works out each company's key.
  await CompanyVisit.create(visits.map(([company, kind, days, hour, venue, note]) => ({ campus: DEMO, company, kind, startsAt: on(days, hour), endsAt: on(days, hour + (kind === 'interviews' ? 8 : 2)), venue, note, addedBy: placement })));
}

const NOTES = ['Bring a CV you have really sent somewhere.', 'We will do one full round, then talk about it.', 'Tell me what you are worst at when you book.', 'Come ten minutes early and settle down.'];
const TO_THEM = ['Good answers, buried. Say the point first, then the reason.', 'You know your project well. Next time, say what you would do differently.', 'Slow down. You had the answer and talked past it.', 'Strong start. When you did not know, you said so, which is right.'];
const TO_US = ['The most useful forty-five minutes of my week.', 'Told me what was wrong, kindly. That is what I came for.', 'I rewrote half my CV that evening.', 'Asked what they really ask. I was not ready, and now I am.'];

async function addSessions(practised: readonly Student[], students: readonly Student[], nikhil: Student, farah: Student): Promise<void> {
  const chance = new Chance(59);
  const hosts = students.filter(({ hosts }) => hosts);
  const hostFor = (student: Student) => chance.pick(hosts.filter((host) => host.portal === student.portal && host !== student && host.keen > chance.next()).concat(farah));
  const slot = <T extends object>(mentor: Student, startAt: Date, more: T) => ({
    mentor: mentor._id, campus: DEMO, startAt, endAt: new Date(startAt.getTime() + 45 * 60_000), sessionType: PRACTICE[mentor.portal], notes: chance.pick(NOTES), meetingLink: 'https://meet.example.com/demo-room', createdAt: new Date(startAt.getTime() - 7 * DAY), ...more,
  });
  const over = (mentor: Student, student: Student, startAt: Date) => {
    const scores = (keys: readonly string[], least: number) => new Map(keys.map((key) => [key, chance.between(least, 5)]));
    const completedAt = new Date(startAt.getTime() + HOUR);
    return slot(mentor, startAt, {
      status: 'completed', bookedBy: student._id, bookedAt: new Date(startAt.getTime() - 3 * DAY), completedAt,
      mentorFeedback: { scores: scores(['preparedness', 'structure', 'communication', 'depth'], 2), comments: chance.pick(TO_THEM), submittedAt: completedAt }, menteeFeedback: { scores: scores(['usefulness', 'candour', 'preparedness'], 4), comments: chance.pick(TO_US), submittedAt: completedAt },
    });
  };
  // More each week than the one before, as word gets round.
  const past = practised.flatMap((student) => Array.from({ length: chance.yes(0.3) ? 2 : 1 }, () => over(hostFor(student), student, on(-Math.ceil(chance.next() ** 1.25 * 82), chance.between(17, 21)))));
  const ahead = hosts.filter(({ keen }) => keen > 0.6).map((host, index) => slot(host, on(1 + (index % 13), 17 + (index % 5)), index % 4 === 0 ? { status: 'booked', bookedBy: chance.pick(practised.filter(({ senior }) => !senior))._id, bookedAt: ago(1), bookingNote: 'First one. Go easy, then do not.' } : { status: 'available' }));
  const missed = chance.some(practised, 7).map((student) => slot(hostFor(student), on(-chance.between(5, 70), 18), { status: 'no_show', bookedBy: student._id, bookedAt: ago(75) }));
  const withFarah = over(farah, nikhil, on(-4, 18));
  const mine = [
    withFarah,
    slot(farah, on(1, 19), { status: 'booked', bookedBy: nikhil._id, bookedAt: ago(2), bookingNote: 'Bluepeak Labs on the fifth day from now. I freeze when someone watches me code.' }),
    slot(farah, on(4, 18), { status: 'available' }), slot(farah, on(6, 19), { status: 'available' }),
  ];
  await insert(InterviewSlot, [...past, ...missed, ...ahead, ...mine]);

  // What each host's profile says has to agree with what they did.
  const done = [...past, withFarah];
  await insert(LedgerEntry, done.flatMap(({ mentor, bookedBy, completedAt }) => ([[mentor, 'mock_hosted'], [mentor, 'feedback_given'], [bookedBy, 'mock_attended']] as Array<[Types.ObjectId, PointAction]>).map(([user, action]) => ({
    user, action, track: POINT_RULES[action].track, amount: POINT_RULES[action].points, entityType: 'demo', entity: new Types.ObjectId(), day: dayKey(completedAt), createdAt: completedAt,
  }))));
  const count = (field: 'mentor' | 'bookedBy') => done.reduce((sums, row) => sums.set(String(row[field]), (sums.get(String(row[field])) ?? 0) + 1), new Map<string, number>());
  const write = (counts: Map<string, number>, change: (n: number) => object) => [...counts].map(([id, n]) => ({ updateOne: { filter: { _id: new Types.ObjectId(id) }, update: change(n) } }));
  await User.bulkWrite([...write(count('mentor'), (n) => ({ $set: { sessionsHosted: n, mentorRating: { sum: Math.round(n * 4.7), count: n } }, $inc: { karma: n * (POINT_RULES.mock_hosted.points + POINT_RULES.feedback_given.points) } })), ...write(count('bookedBy'), (n) => ({ $set: { sessionsAttended: n }, $inc: { points: n * POINT_RULES.mock_attended.points } }))]);
}

const STAGES: ReadonlyArray<ApplicationStage> = ['interested', 'interested', 'applied', 'applied', 'applied', 'in_process', 'in_process', 'offer', 'rejected', 'rejected'];

async function addApplications(tracking: readonly Student[], nikhil: Student): Promise<void> {
  const chance = new Chance(61);
  const entry = (user: Types.ObjectId, company: string, track: RoleTrack, stage: ApplicationStage, daysAgo: number, rounds: object[] = [], role = ROLES[track] ?? 'Trainee') => ({
    user, campus: DEMO, company, companyKey: companyKeyOf(company), role, track, source: chance.yes(0.8) ? 'campus' : 'off_campus', stage, rounds, notes: '', createdAt: ago(daysAgo), updatedAt: ago(daysAgo / 3),
    ...(stage === 'interested' ? {} : { appliedAt: ago(daysAgo) }), ...(stage === 'offer' || stage === 'rejected' ? { closedAt: ago(daysAgo / 3) } : {}),
  });
  const rows = tracking.flatMap((student) => {
    const track = chance.pick(TRACKS[student.portal]);
    // Seniors are far enough along to have heard back.
    const stage = () => { const drawn = chance.pick(STAGES); return drawn === 'offer' && !student.senior ? 'applied' : drawn; };
    const [open, ...rest] = chance.some(WORK[student.portal], chance.between(4, 5));
    return [entry(student._id, open, track, chance.pick(['interested', 'applied', 'in_process']), chance.between(4, 50)), ...rest.map((company) => entry(student._id, company, track, stage(), chance.between(4, 50)))];
  });
  const round = (type: RoundType, days: number, outcome: 'pending' | 'cleared' | 'rejected') => ({ type, label: '', scheduledAt: on(days, 10), outcome, notes: '', questionsLogged: outcome === 'cleared' ? 1 : 0, ...(outcome === 'pending' ? {} : { completedAt: on(days, 11), intelPromptedAt: on(days, 12) }) });
  const intern = 'Software engineering intern';
  await insert(Application, [
    ...rows,
    entry(nikhil._id, 'Bluepeak Labs', 'software', 'in_process', 14, [round('shortlist', -9, 'cleared'), round('coding_test', -4, 'cleared'), round('technical', 5, 'pending')], intern),
    entry(nikhil._id, 'Peepal Cloud', 'software', 'applied', 6, [], intern), entry(nikhil._id, 'Tarang Networks', 'software', 'interested', 2, [], 'Network intern'),
    entry(nikhil._id, 'Kaveri Software', 'software', 'rejected', 21, [round('shortlist', -15, 'cleared'), round('technical', -6, 'rejected')], intern),
  ]);
}

let made = 0;
const line = (section: CvSection, title: string, rest: Partial<Omit<CvEntry, 'bullets'>> & { points?: string[] } = {}): CvEntry => {
  const { points = [], ...fields } = rest;
  const id = () => `demo${String((made += 1)).padStart(6, '0')}`;
  return { id: id(), section, title, org: '', when: '', result: '', ...fields, bullets: points.map((text) => ({ id: id(), text })) };
};
async function addCvs(people: readonly Student[]): Promise<void> {
  const chance = new Chance(67);
  const year = new Date().getFullYear();
  await insert(Cv, people.map(({ _id, name, email, portal }) => ({
    user: _id, campus: DEMO, contact: { name, programme: 'Demo University', phone: '', email, place: 'Pune', link: '' }, versions: [{ name: 'General', track: chance.pick(TRACKS[portal]) }], createdAt: ago(30), updatedAt: ago(6),
    entries: email === NIKHIL.email
      ? [
          line('education', 'B.Tech, Computer science', { org: 'Demo University', result: '8.6 / 10', when: String(year + 2) }),
          line('projects', 'Mess menu for the whole campus', { org: 'Class project, team of three', when: String(year), points: ['Built the server and the search; 410 students used it in its first month', 'Cut the time to load the week’s menu from 4 seconds to 0.8 by caching it'] }),
          line('projects', 'Attendance from a photo', { org: 'Weekend build', when: String(year), points: ['Counts heads in a lecture hall to within two, on a phone'] }),
          line('responsibility', 'Electronics lead', { org: 'Robotics Club', when: String(year), points: ['Ran the wiring for a line-follower that came fourth of 38 teams'] }), line('skills', 'Languages', { org: 'Python, TypeScript, C++' }), line('interests', 'Chess, badly. Cycling, better.'),
        ]
      : [line('education', 'Demo University', { when: String(year + 1) }), line('projects', 'Final project', { when: String(year), points: ['Finished on time with a team of four'] }), line('skills', 'Tools', { org: 'Excel, SQL' })],
  })));
}

async function addGroups(people: readonly Student[], nikhil: Student): Promise<void> {
  const chance = new Chance(71);
  const topics = ['gd-remote', 'gd-ai-hiring', 'gd-quick-commerce', 'gd-kirana', 'gd-exams', 'gd-ev', 'gd-social-media', 'gd-placements'];
  const group = (members: readonly Student[], startsAt: Date, more: object = {}) => {
    const topicId = chance.pick(topics);
    return { _id: new Types.ObjectId(), campus: DEMO, kind: 'gd' as const, topicId, title: TOPIC_BY_ID.get(topicId)?.title ?? '', minutes: KIND_META.gd.lengths[1], host: members[0]._id, startsAt, seats: 8, place: 'Library, ground floor', members: members.map(({ _id }) => ({ user: _id, joinedAt: new Date(startsAt.getTime() - DAY) })), ...more };
  };
  const order = chance.some(people, people.length);
  const over = [];
  for (let from = 0; from < order.length; from += 7) {
    const here = order.slice(from, from + 7);
    if (here.length < 3) break;
    const startsAt = on(-3 - (from / 7) * 2, 19);
    const row = group(here, startsAt);
    over.push({ ...row, startedAt: startsAt, members: row.members.map((member) => ({ ...member, hereAt: startsAt, ratedAt: new Date(startsAt.getTime() + HOUR) })) });
  }
  const others = people.filter((student) => student !== nikhil && !student.senior);
  await insert(PracticeGroup, [...over, group(chance.some(others, 4), on(1, 20)), group(chance.some(others, 5), on(2, 19)), group(chance.some(others, 3), on(4, 20))]);
  await insert(PracticeRating, over.slice(0, 8).flatMap((row) => row.members.flatMap((from) => row.members.filter((to) => to !== from).slice(0, 4).map((to) => ({
    campus: DEMO, group: row._id, kind: 'gd', from: from.user, to: to.user, note: '', scores: { content: chance.between(2, 5), clarity: chance.between(3, 5), listening: chance.between(2, 5), steering: chance.between(2, 5) }, createdAt: row.startsAt,
  })))));
}

/** Cards that students made and shared, and which two each field studies: enough together to count as having revised. */
const DECKS: Record<string, readonly [title: string, about: string, portal: PortalId]> = {
  'code-complexity': ['Big O, until it sticks', 'Made the week before my first coding round', 'engineering'], 'engineering-basics': ['Core round: the first ten questions', 'What they open with, whatever the company', 'engineering'], 'finance-basics': ['Finance round, the night before', 'Statements, ratios, and one valuation', 'management'],
  'consulting-toolkit': ['Cases without a framework name', 'What to say instead of “the four Ps”', 'management'], 'accounts-economics': ['Accounts, from zero', 'For anyone who has a bank interview', 'arts'], 'history-taking': ['Taking a history, in order', 'The order is the answer', 'medicine'], 'reading-a-case': ['Reading a judgment fast', 'Facts, question, reason, result', 'law'], 'analytics-core': ['Numbers, in plain words', 'Averages, spreads, and when they lie', 'general'],
};
async function addCards(people: readonly Student[], nikhil: Student): Promise<void> {
  const chance = new Chance(73);
  const decks = Object.entries(DECKS).map(([id, [title, about, portal]]) => {
    const starter = STARTER_BY_ID.get(id)!;
    const owner = people.find((student) => student.senior && (student.portal === portal || portal === 'general')) ?? people[0];
    return { _id: new Types.ObjectId(), portal, title, about, track: starter.track, owner: owner._id, cards: starter.cards.map(([front, back]) => ({ _id: new Types.ObjectId(), front, back })) };
  });
  await insert(Deck, decks.map(({ _id, title, about, track, owner, cards }) => ({ _id, campus: DEMO, owner, title, about, track, shared: true, count: cards.length, createdAt: ago(50), updatedAt: ago(20) })));
  await insert(Card, decks.flatMap(({ _id, cards }) => cards.map((card) => ({ ...card, deck: _id, campus: DEMO }))));
  const study = people.flatMap(({ _id: user, portal }) => decks.filter((deck) => deck.portal === portal || deck.portal === 'general').map((deck) => ({ user, deck })));
  // Nikhil has begun one, and has cards waiting.
  const [bigO] = decks;
  await insert(CardMemory, bigO.cards.slice(0, 8).map((card, index) => ({ user: nikhil._id, card: card._id, deck: bigO._id, interval: 3, ease: 2.5, reps: 2, lapses: 0, reviewedAt: ago(4 - (index % 3)), due: ago(index < 5 ? 0.5 : -2), createdAt: ago(9) })));
  await insert(DeckStudy, [{ user: nikhil._id, deck: bigO._id, createdAt: ago(9) }]);
  await insert(DeckStudy, study.map(({ user, deck }) => ({ user, deck: deck._id, createdAt: ago(24) })));
  await insert(CardMemory, study.flatMap(({ user, deck }) => deck.cards.map((card) => {
    const reviewedAt = ago(chance.between(1, 9));
    const interval = chance.pick([1, 3, 7, 7, 14]);
    return { user, card: card._id, deck: deck._id, interval, ease: 2.5, reps: chance.between(1, 4), lapses: chance.between(0, 1), reviewedAt, due: new Date(reviewedAt.getTime() + interval * DAY), createdAt: ago(20) };
  })));
}

const QUESTIONS: ReadonlyArray<[company: string, track: RoleTrack, round: RoundType, question: string, guidance: string, difficulty: 'warmup' | 'standard' | 'brutal', portal: PortalId]> = [
  ['Bluepeak Labs', 'software', 'technical', 'You have a list of a million phone numbers and need the ten most called. How?', 'Start with a count in a hash table, then say why a heap of ten beats sorting it all. They will ask what happens when it does not fit in memory.', 'standard', 'engineering'],
  ['Bluepeak Labs', 'software', 'technical', 'Walk me through what happens between typing an address and seeing the page.', 'They stop you wherever you sound sure and go two levels down. Pick the part you really know and linger there.', 'standard', 'engineering'],
  ['Bluepeak Labs', 'software', 'hr', 'Tell me about something you built that nobody used.', 'They want to hear what you learnt, not why the users were wrong.', 'warmup', 'engineering'],
  ['Kaveri Software', 'software', 'coding_test', 'Merge overlapping time slots from a list of bookings.', 'Sort by start time first. Most of the marks are in the two edge cases: touching slots, and one inside another.', 'standard', 'engineering'],
  ['Kaveri Software', 'data_ai', 'technical', 'Your model is 97% accurate and useless. How can that be?', 'Class balance. Give an example with numbers, then say what you would measure instead.', 'standard', 'engineering'],
  ['Aravali Motors', 'core_engineering', 'technical', 'Why is a car’s drive shaft hollow?', 'Stress is highest at the surface. Then they ask you to put a number on the weight saved.', 'standard', 'engineering'],
  ['Vindhya Steel', 'core_engineering', 'technical', 'Draw the iron-carbon diagram and tell me where our product sits on it.', 'Nobody remembers all of it. Get the two important lines right and say what you are unsure of.', 'brutal', 'engineering'],
  ['Bluepeak Consulting', 'consulting', 'case', 'A chain of tea stalls sells more cups each year and makes less money. Why?', 'Split it into price, cost and mix before saying anything clever. It was the mix.', 'brutal', 'management'],
  ['Bluepeak Consulting', 'consulting', 'final', 'Tell me about a time you were right and nobody listened.', 'Two sentences on being right, and the rest on what you did next.', 'standard', 'management'],
  ['Sahyadri Bank', 'finance', 'technical', 'Two companies earn the same profit. One is worth twice as much. Give me three reasons.', 'Listing them is the easy half. They make you choose one and defend it.', 'standard', 'management'],
  ['Monsoon Foods', 'marketing', 'group_discussion', 'Ten-minute delivery is a good business and a bad idea.', 'Eleven people, eight minutes. Whoever summed up at the end was called back.', 'standard', 'management'],
  ['Sahyadri Bank', 'banking', 'hr', 'A customer you like asks you to backdate a form. What do you say?', 'Say no in the first sentence. Being kind about it comes second.', 'warmup', 'arts'],
  ['Saffron Retail', 'accounting', 'technical', 'Stock is up, sales are flat. What do you look at first?', 'Ask how the stock was counted before reaching for a ratio.', 'standard', 'arts'],
  ['Banyan Hospitals', 'clinical', 'viva', 'A made-up patient, fifty-four, chest pain for an hour. Talk me through the first ten minutes.', 'They want the order, said out loud. Do not start with the diagnosis.', 'brutal', 'medicine'],
  ['City Care Clinics', 'community_health', 'viva', 'A village has clean water and still has cholera. Where do you look?', 'How the water is stored at home. Ask before you assume.', 'standard', 'medicine'],
  ['Harbour Legal', 'corporate_law', 'technical', 'Your client signed without reading. Can they get out of it?', 'Begin with the general rule, then the ways out, narrowest first.', 'standard', 'law'],
  ['Rao Mehta Chambers', 'litigation', 'drafting_test', 'Draft the first page of a plaint for a security deposit that was never returned.', 'Facts in order, one to a paragraph. They read the prayer first.', 'brutal', 'law'],
];
async function addQuestions(students: readonly Student[], nikhil: Student): Promise<void> {
  const chance = new Chance(79);
  await insert(InterviewQuestion, QUESTIONS.map(([company, track, roundType, question, guidance, difficulty, portal]) => {
    const seniors = students.filter((student) => student.portal === portal && student.senior);
    const upvotes = chance.some(students, chance.between(6, 34)).map(({ _id }) => _id);
    const role = ROLES[track] ?? 'Trainee';
    return { question, company, role, tags: [], guidance, contributor: roundType === 'coding_test' ? nikhil._id : chance.pick(seniors)._id, campus: DEMO, companyKey: companyKeyOf(company), track, roundType, difficulty, askedAt: ago(chance.between(5, 300)), anonymous: roundType !== 'coding_test' && chance.yes(0.2), verified: chance.yes(0.6), upvotes, upvoteCount: upvotes.length };
  }));
}

async function addOffers(): Promise<void> {
  const chance = new Chance(83);
  const paid: ReadonlyArray<[RoleTrack, readonly string[], low: number, high: number]> = [['software', EMPLOYERS.software, 650_000, 1_800_000], ['core_engineering', EMPLOYERS.core, 450_000, 800_000], ['consulting', ['Bluepeak Consulting', 'Harbour Capital'], 1_100_000, 2_200_000], ['finance', ['Sahyadri Bank', 'Harbour Capital'], 700_000, 1_400_000]];
  await insert(Offer, paid.flatMap(([track, companies, low, high]) => Array.from({ length: 7 }, () => {
    const company = chance.pick(companies);
    return { campus: DEMO, company, companyKey: companyKeyOf(company), role: ROLES[track], location: chance.pick(['Pune', 'Bengaluru', 'Hyderabad', 'Mumbai']), baseSalary: Math.round((low + chance.next() * (high - low)) / 50_000) * 50_000, signingBonus: chance.yes(0.3) ? 50_000 : 0, offerType: 'full_time', track, createdAt: ago(chance.between(3, 60)) };
  })));
}

/** How ready the batch was each week until now. It ends at what the figures say today, whatever that comes to. */
async function addHistory(): Promise<void> {
  const today = await buildReadiness(DEMO);
  if (!today) throw new Error('Too few students to say how ready they are.');
  const { ready } = today.all.shares;
  const now = typeof ready === 'number' ? ready : 30;
  const weeks = 10;
  await insert(ReadinessSnapshot, Array.from({ length: weeks }, (_, index) => {
    const back = weeks - index;
    const share = Math.round((now * (1 - back / (weeks + 2))) / 5) * 5;
    return { campus: DEMO, day: dayKey(ago(back * 7)), createdAt: ago(back * 7), report: { ...today, all: { ...today.all, shares: { ...today.all.shares, ready: share } } } };
  }));
}
