import { Types } from 'mongoose';
import { campusMonthly, monthKey } from '@campus/core/ai-usage/quotas';
import { addReply } from '@campus/core/feed/discussion';
import AiQuotaCounter from '@campus/core/models/AiQuotaCounter';
import AiUsage from '@campus/core/models/AiUsage';
import AuditLog, { type AuditAction } from '@campus/core/models/AuditLog';
import Bounty from '@campus/core/models/Bounty';
import CaseComp from '@campus/core/models/CaseComp';
import Invitation from '@campus/core/models/Invitation';
import Job from '@campus/core/models/Job';
import Notification from '@campus/core/models/Notification';
import Post from '@campus/core/models/Post';
import Report from '@campus/core/models/Report';
import Resource from '@campus/core/models/Resource';
import RoomMessage from '@campus/core/models/RoomMessage';
import StudyRoom from '@campus/core/models/StudyRoom';
import Task from '@campus/core/models/Task';
import User from '@campus/core/models/User';
import Whisper from '@campus/core/models/Whisper';
import type { PortalId } from '@campus/core/portals';
import { insert } from '../bulk';
import { ago, at, Chance, DAY, DEMO, HOUR, idOf, on } from './made-up';
import { FARAH, MODERATOR, NIKHIL, STAFF, type Student } from './people';

/** A page that says it stands in for a real file, so a link in the demo leads somewhere sensible. */
const SAMPLE_FILE = '/samples/notes.pdf';

type Said = [portal: PortalId, senior: boolean, audience: 'everyone' | 'campus' | 'portal', category: 'ask' | 'general' | 'event' | 'club' | 'lost_found', hoursAgo: number, content: string, replies?: readonly string[]];
const POSTS: readonly Said[] = [
  ['engineering', true, 'campus', 'general', 3, 'The Bluepeak Labs shortlist has nineteen names on it. If yours is there, I have two free evenings for mocks. If it is not, come anyway, the next one is in a week.', ['Booked Thursday. Thank you.', 'You did this for me last year and I still tell people about it.']],
  ['management', false, 'everyone', 'ask', 6, 'Has anyone here explained a career gap in an interview without it taking over the whole conversation?', ['One line on what happened, one on what you did with the time, then stop talking. They move on if you do.', 'Practise it out loud. It sounds twice as long in the room.']],
  ['medicine', true, 'campus', 'event', 9, 'First-aid afternoon in the quad on Saturday, open to every department. Two hours, no slides, and you leave able to help someone.', ['Law is coming. We have eleven people already.']],
  ['law', false, 'everyone', 'club', 14, 'The debate club is short of people who disagree with us. No experience needed. Tuesdays at six, room 204.'],
  ['arts', true, 'everyone', 'general', 20, 'I kept every past paper since first year. They are under Resources now, with answers where I could work them out. Corrections welcome.', ['The 2023 one has question 4 wrong, I think. Sent you a note.', 'This just saved my weekend.']],
  ['engineering', false, 'portal', 'ask', 26, 'Is it normal to understand recursion in the lecture and lose it on the way back to the hostel?', ['Yes. Write out what the call stack looks like on paper, three times. It stays.', 'I lost it for a whole term. It comes back.']],
  ['management', true, 'campus', 'general', 31, 'Group discussion practice is at seven in the library, ground floor. Bring one number you can defend.'],
  ['general', false, 'everyone', 'lost_found', 38, 'Found: one blue water bottle, one umbrella, and somebody’s thermodynamics notes, all at the same bench. The notes are at the front desk.', ['The notes are mine. The umbrella is not, but I admire the optimism.']],
  ['medicine', false, 'portal', 'ask', 44, 'How do you all stay awake for the eight o’clock ward round? Asking for my entire batch.'],
  ['law', true, 'campus', 'general', 52, 'The moot bench needs people to play witnesses. You are given a story and told to stick to it. It is more fun than it sounds.', ['In. I have been preparing for this my whole life.']],
  ['arts', false, 'everyone', 'ask', 61, 'Is the campus bank account worth opening, or do I keep the one from home?'],
  ['engineering', true, 'everyone', 'general', 75, 'Three things I wish I had known before my first technical round: say your plan first, ask what the input looks like, and test the empty case before they do.', ['Pinning this above my desk.', 'The empty case. Every time.']],
  ['management', false, 'campus', 'event', 90, 'The start-up evening has space for four more teams. An idea on one page is enough to get in.'],
  ['arts', true, 'portal', 'general', 110, 'Bank exam group: we do one paper together on Sunday mornings and mark each other’s. Quiet, and it works.'],
];

const FILES: ReadonlyArray<[portal: PortalId, title: string, course: string, term: string, kind: 'class_notes' | 'summary' | 'past_paper' | 'slide_deck']> = [
  ['engineering', 'Operating systems: the whole course on nine pages', 'Operating Systems', 'Semester 4', 'summary'], ['engineering', 'Databases: past papers, five years', 'Database Systems', 'Semester 4', 'past_paper'], ['engineering', 'Signals and systems, class notes', 'Signals and Systems', 'Semester 3', 'class_notes'],
  ['engineering', 'Strength of materials: every formula, and when to use it', 'Strength of Materials', 'Semester 3', 'summary'], ['management', 'Corporate finance: worked problems', 'Corporate Finance', 'Term III', 'past_paper'], ['management', 'Marketing cases, one page each', 'Marketing Management', 'Term II', 'summary'],
  ['management', 'Operations, session slides in order', 'Operations Management', 'Term I', 'slide_deck'], ['arts', 'Income tax: solved examples', 'Taxation', 'Semester 4', 'class_notes'], ['arts', 'Business statistics, past papers', 'Business Statistics', 'Semester 2', 'past_paper'],
  ['medicine', 'Pharmacology: the drugs that come up', 'Pharmacology', 'Third year, part one', 'summary'], ['medicine', 'Anatomy of the hand, drawn', 'Anatomy', 'First year', 'class_notes'], ['law', 'Criminal law: twenty cases in twenty lines', 'Criminal Law', 'Semester 3', 'summary'],
  ['law', 'How to write a memorial, from someone who lost twice', 'Moot Court', 'Semester 5', 'class_notes'],
];

export interface Staff { admin: Types.ObjectId; placement: Types.ObjectId }

export async function addCampusLife(students: readonly Student[], staff: Staff): Promise<void> {
  const nikhil = students.find(({ email }) => email === NIKHIL.email)!;
  const farah = students.find(({ email }) => email === FARAH.email)!;
  await Promise.all([addPosts(students), addFiles(students), addCorners(students, staff), addNikhilsDay(nikhil, farah), addOfficeTraces(students, staff)]);
}

async function addPosts(students: readonly Student[]): Promise<void> {
  const chance = new Chance(89);
  const someone = (portal: PortalId, senior: boolean) => chance.pick(students.filter((student) => student.portal === portal && student.senior === senior && student.email !== NIKHIL.email));
  for (const [portal, senior, audience, category, hours, content, replies = []] of POSTS) {
    const author = someone(portal, senior);
    const { _id } = await Post.create({
      campus: DEMO, portal, audience, category, content, author: author._id, batch: author.batch, createdAt: new Date(Date.now() - hours * HOUR), reactionCounts: { useful: chance.between(2, 26), agree: chance.between(0, 14), funny: chance.between(0, 9), seen_it: chance.between(0, 6) },
    });
    for (const reply of replies) await addReply({ _id, campus: DEMO, audience }, String(chance.pick(students.filter((student) => student.portal === portal && student !== author))._id), reply);
  }
  const [spam, rude] = [someone('arts', false), someone('management', false)];
  const [one, other] = chance.some(students.filter(({ keen, email }) => keen > 0.5 && email !== MODERATOR.email && email !== NIKHIL.email), 2);
  const [first] = await Post.create([
    { campus: DEMO, portal: 'arts', audience: 'campus', category: 'general', content: 'Earn from your phone, two hours a day, no work. Message me for the link, first fifty only.', author: spam._id, batch: spam.batch, createdAt: ago(1.2) },
  ]);
  await insert(Report, [
    { reporter: one._id, campus: DEMO, targetType: 'post', target: first._id, reason: 'spam', detail: 'He has sent this to our whole hostel.', excerpt: first.content, status: 'open', createdAt: ago(1) },
    { reporter: other._id, campus: DEMO, targetType: 'user', target: rude._id, reason: 'harassment', detail: 'Keeps writing to a friend who asked them to stop.', status: 'open', createdAt: ago(0.4) },
  ]);
}

async function addFiles(students: readonly Student[]): Promise<void> {
  const chance = new Chance(97);
  await insert(Resource, FILES.map(([portal, title, course, term, kind]) => ({
    campus: DEMO, portal, title, course, term, kind, author: chance.pick(students.filter((student) => student.portal === portal && student.senior))._id, description: '', fileUrl: SAMPLE_FILE, fileName: 'notes.pdf', fileType: 'pdf', fileSize: chance.between(4, 90) * 100_000,
    tags: [], upvoteCount: chance.between(4, 88), downloads: chance.between(30, 420), honorCodeAffirmed: true, createdAt: ago(chance.between(2, 70)),
  })));
  // The ones that came with the twelve, brought into line.
  const first = await Resource.find({ campus: DEMO, fileUrl: { $ne: SAMPLE_FILE } }).select('_id').sort({ title: 1 }).lean();
  await Resource.collection.bulkWrite(first.map(({ _id }) => ({ updateOne: { filter: { _id }, update: { $set: { fileUrl: SAMPLE_FILE, upvoteCount: chance.between(9, 60), downloads: chance.between(60, 300), createdAt: ago(chance.between(4, 60)) } } } })));
}

/** The smaller corners: competitions, openings, course reviews, costs to split, a study room with people in it. */
async function addCorners(students: readonly Student[], { placement }: Staff): Promise<void> {
  const chance = new Chance(101);
  const seniors = students.filter(({ senior, keen }) => senior && keen > 0.5);
  const nikhil = idOf(NIKHIL.email);
  const comp = (title: string, category: string, days: number, description: string, teamSize: string, eligibility: string, prizePool = '') => ({
    title, category, description, teamSize, eligibility, prizePool, host: 'Demo University', registrationDeadline: on(days, 23, 59), eventDate: on(days + 12, 9), url: 'https://example.com/demo', source: 'partner', campuses: [DEMO], addedBy: placement, savedBy: [...chance.some(students.filter(({ _id }) => !_id.equals(nikhil)), chance.between(5, 30)).map(({ _id }) => _id), ...(category === 'hackathon' ? [nikhil] : [])], createdAt: ago(6),
  });
  await insert(CaseComp, [
    comp('Thirty-six hours: the campus hackathon', 'hackathon', 8, 'Any language, any department. Mentors are on the floor all night, and there is tea.', '2 to 4', 'Any student', '₹50,000'), comp('The open moot', 'moot', 13, 'One constitutional problem, two rounds, and a bench that has read your memorial.', '3', 'Law students'),
    comp('The tea stall case', 'consulting', 5, 'Ten slides on why a busy stall loses money. The finalists present to the owner.', '3', 'Any student', '₹20,000'), comp('The clinical quiz', 'quiz', 10, 'Preclinical and clinical rounds, with buzzers.', '2', 'Medical and health students'),
    comp('Ten-minute research', 'research', 19, 'Tell people from other subjects what you are working on, in ten minutes and no jargon.', '1', 'Any student'),
  ]);
  const opening = (title: string, kind: string, description: string, commitment: string, days: number, org = '') => ({ author: chance.pick(seniors)._id, campus: DEMO, title, kind, org, description, commitment, closesAt: on(days, 23, 59), isActive: true, invitesContact: true, createdAt: ago(3) });
  await insert(Job, [
    opening('Robotics Club: someone who can solder', 'club_role', 'We build one robot a term and break it twice. You would look after the board and teach two first years.', 'light', 9), opening('Teaching assistant, first-year programming', 'teaching_assistant', 'Two lab sessions a week and some marking. Paid at the usual rate.', 'moderate', 6),
    opening('Price a new menu for the campus café', 'live_project', 'Six weeks with the owner. Talk to customers, test two prices, and present what you find.', 'moderate', 12, 'The campus café'), opening('Legal aid desk, Saturdays', 'club_role', 'You take notes, a senior gives the advice. Any department.', 'light', 15),
  ]);
  const review = (targetName: string, targetType: 'course' | 'professor', rows: ReadonlyArray<[number, number, number, string]>) => rows.map(([rating, difficulty, workload, content]) => ({ targetName, targetType, rating, difficulty, workload, content }));
  const reviews = [
    ...review('Operating Systems', 'course', [[5, 4, 4, 'The labs are the course. Start each one the day it is set.'], [4, 4, 5, 'Hard, fair, and the only subject I still use.'], [4, 5, 4, 'Read the assignment twice. It says more than it seems to.']]),
    ...review('Marketing Management', 'course', [[4, 2, 3, 'Lots of cases. Speak early or you will not get a turn.'], [4, 3, 3, 'The group project depends on your group. Choose with care.'], [3, 2, 2, 'Light until the last two weeks.']]),
  ];
  const writers = chance.some(students, reviews.length);
  // Not in bulk: a hook works out what each review is filed under.
  await Whisper.create(reviews.map((row, index) => ({ ...row, author: writers[index]._id, campus: DEMO, createdAt: ago(2 + index * 5) })));
  const [ride, paper] = chance.some(seniors, 2);
  await insert(Bounty, [
    { campus: DEMO, owner: ride._id, title: 'Cab to the airport, Friday at six', description: 'Four seats, one of them mine. From the main gate, on time.', totalCost: 1_800, slotsRequired: 4, slotsFilled: [ride._id, ...chance.some(students, 2).map(({ _id }) => _id)], category: 'travel', status: 'open', createdAt: ago(0.4) },
    { campus: DEMO, owner: paper._id, title: 'Newspaper for the hostel floor', description: 'One subscription for the common room, for the term.', totalCost: 900, slotsRequired: 6, slotsFilled: [paper._id, ...chance.some(students, 3).map(({ _id }) => _id)], category: 'subscription', status: 'open', createdAt: ago(3) },
  ]);
  const expiresAt = new Date(Date.now() + 7 * DAY);
  const [host, ...others] = chance.some(students.filter(({ portal }) => portal === 'engineering'), 4);
  const room = await StudyRoom.create({ title: 'Graphs and trees before Bluepeak', topic: 'Data structures', campus: DEMO, isGlobal: false, createdBy: host._id, expiresAt });
  const lines = ['One problem every twenty minutes, then we compare.', 'I am in. Start with something that is not a maze.', 'Shortest path with one road you may use for free. Go.', 'That is just two graphs stacked on each other, is it not?', 'It took me an hour to see that last year.'];
  await insert(RoomMessage, lines.map((content, index) => ({ room: room._id, author: [host, ...others][index % 4]._id, content, expiresAt, createdAt: new Date(Date.now() - (lines.length - index) * 6 * 60_000) })));
}

/** What the student whose phone is shown has on today. */
async function addNikhilsDay(nikhil: Student, farah: Student): Promise<void> {
  const task = (title: string, type: string, priority: string, dueAt: Date, more: object = {}) => ({ user: nikhil._id, title, type, priority, dueAt, createdAt: ago(4), ...more });
  await insert(Task, [
    task('Operating systems lab 5', 'assignment', 'high', on(0, 23, 59), { course: 'Operating Systems' }), task('Read the Bluepeak Labs question list', 'personal', 'medium', on(1, 21)), task('Statistics problem set', 'assignment', 'medium', on(3, 23, 59), { course: 'Statistics' }),
    task('Send Farah the new project page', 'personal', 'low', on(-1, 20), { status: 'completed', completedAt: ago(1.5), completedOnTime: true }),
  ]);
  await User.updateOne({ _id: nikhil._id }, { $set: { bio: 'Second year, computer science. Built the mess menu app that half the campus opens at noon. Looking for a first internship.', specializations: ['Software'] } });
  const note = (kind: string, title: string, body: string, href: string, hours: number, more: object = {}) => ({ user: nikhil._id, kind, title, body, href, createdAt: new Date(Date.now() - hours * HOUR), ...more });
  await insert(Notification, [
    note('session_reminder', 'Your mock is tomorrow at 7 pm', 'With Farah Siddiqui. Bring one project you can explain to the last line.', '/sessions', 2), note('post_reply', 'Farah Siddiqui replied to your post', 'Tell me when the line is short. I would pay for that.', '/feed', 9, { actor: farah._id }),
    note('question_upvoted', 'Six people found your question useful', 'Merge overlapping time slots from a list of bookings.', '/intel', 40, { readAt: ago(1) }),
  ]);
}

/** What the people who run the place would have done by now, so that their own pages are not empty. */
async function addOfficeTraces(students: readonly Student[], { admin, placement }: Staff): Promise<void> {
  const chance = new Chance(103);
  const month = monthKey();
  const features = (student: Student, index: number, when: string) => ({ user: student._id, campus: DEMO, month: when, feature: (['interview', 'interview', 'debrief', 'roast', 'cv_advice'] as const)[index % 5], calls: chance.between(2, 19), inputTokens: chance.between(4, 40) * 1_000, outputTokens: chance.between(1, 12) * 1_000 });
  const usage = chance.some(students, 78).map((student, index) => features(student, index, month));
  const [year, number] = month.split('-').map(Number);
  const monthsAgo = (count: number) => new Date(Date.UTC(year, number - 1 - count, 1)).toISOString().slice(0, 7);
  const before = [31, 47, 64].flatMap((people, index) => chance.some(students, people).map((student, n) => features(student, n, monthsAgo(3 - index))));
  await insert(AiUsage, [...before, ...usage]);
  const allowance = campusMonthly(0).window({ id: '', campus: DEMO }, new Date());
  await AiQuotaCounter.create({ key: allowance.key, used: usage.reduce((sum, { calls }) => sum + calls, 0), expiresAt: allowance.resetsAt });
  await insert(Invitation, ['new.coordinator', 'visiting.faculty'].map((name, index) => ({ email: at(name), campus: DEMO, role: index ? 'mentor' : 'placement_office', tokenHash: `demo-invitation-${index}`, expiresAt: on(9, 12), delivered: true, invitedBy: admin, createdAt: ago(2 + index) })));
  const did = (days: number, by: 'admin' | 'placement', action: AuditAction, type: string, label: string, detail: object = {}) => ({ actor: by === 'admin' ? admin : placement, actorName: STAFF[by].name, actorRole: STAFF[by].role, campus: DEMO, action, targetType: type, targetLabel: label, detail, createdAt: ago(days) });
  await insert(AuditLog, [
    did(94, 'admin', 'college.branded', 'college', DEMO, { fields: ['branding'] }), did(92, 'admin', 'member.invited', 'invitation', STAFF.placement.email, { role: 'placement_office' }), did(48, 'placement', 'lessons.published', 'lessons', 'Placement season here'),
    did(30, 'placement', 'season.saved', 'season', 'Placements'), did(12, 'placement', 'visit.created', 'visit', 'Bluepeak Labs'), did(6, 'placement', 'comp.created', 'comp', 'Thirty-six hours: the campus hackathon'), did(2, 'admin', 'member.invited', 'invitation', at('new.coordinator'), { role: 'placement_office' }),
  ]);
}
