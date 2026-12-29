import Institute from '@campus/core/models/Institute';
import { institutes } from '@campus/core/institutes/directory';
import InterviewSlot from '@campus/core/models/InterviewSlot';
import Post, { type PostAudience } from '@campus/core/models/Post';
import Resource from '@campus/core/models/Resource';
import User from '@campus/core/models/User';
import { portalOf, type PortalId } from '@campus/core/portals';
import { place } from '@campus/core/portals/studies';
import { addReply } from '@campus/core/feed/discussion';
import { Accounts } from './demo/accounts';
import { at, DEMO as DEMO_UNIVERSITY, HOUR, idOf, on } from './demo/made-up';

/**
 * Someone in every field at a made-up university, so that each portal and the
 * feed they share have something in them. `npm run demo` starts from these and
 * fills the rest of the place.
 */

export interface Pair {
  portal: PortalId;
  course: string;
  department: string;
  junior: { name: string; email: string; year: number };
  senior: { name: string; email: string; year: number; headline: string };
  posts: Array<{ by: 'junior' | 'senior'; audience: PostAudience; category: 'ask' | 'general'; content: string; reply?: string }>;
  notes: { title: string; course: string };
}

export const PAIRS: readonly Pair[] = [
  {
    portal: 'engineering', course: 'B.Tech', department: 'Computer science',
    junior: { name: 'Nikhil Varma', email: at('nikhil'), year: 2 }, senior: { name: 'Farah Siddiqui', email: at('farah'), year: 4, headline: 'Two internships in, still scared of pointers' },
    posts: [
      { by: 'junior', audience: 'everyone', category: 'ask', content: 'Building a mess-menu app for a class project. What would you actually open it for, other than to be disappointed?', reply: 'Tell me when the line is short. I would pay for that.' },
      { by: 'senior', audience: 'portal', category: 'general', content: 'Coding round this week had one graph question and one on intervals. Practise saying your plan before you type.' },
    ],
    notes: { title: 'Data structures: every tree on two pages', course: 'Data Structures' },
  },
  {
    portal: 'medicine', course: 'MBBS', department: 'General medicine',
    junior: { name: 'Aisha Thomas', email: at('aisha'), year: 2 }, senior: { name: 'Karthik Subramaniam', email: at('karthik'), year: 4, headline: 'Will hold a mock viva until you stop saying “um”' },
    posts: [
      { by: 'senior', audience: 'everyone', category: 'general', content: 'Reading room stays open until 2 during exams, for every department. Bring a jacket, the cooling has no mercy.' },
      { by: 'junior', audience: 'portal', category: 'ask', content: 'How do you all remember the cranial nerves without the rude version?', reply: 'You do not. Nobody does. Accept it.' },
    ],
    notes: { title: 'Physiology: cardiac cycle, drawn slowly', course: 'Physiology' },
  },
  {
    portal: 'law', course: 'BA LLB', department: 'Constitutional law',
    junior: { name: 'Rhea Dutta', email: at('rhea'), year: 2 }, senior: { name: 'Imran Qureshi', email: at('imran'), year: 5, headline: 'Judge at three college moots, interrupts politely' },
    posts: [
      { by: 'junior', audience: 'everyone', category: 'ask', content: 'Debate club needs two people who are not from law, because apparently we all argue the same way. Any department. No experience needed.' },
      { by: 'senior', audience: 'campus', category: 'general', content: 'Legal aid clinic is at the community hall on Saturday. We need people to run the desk, and you do not have to be a law student.' },
    ],
    notes: { title: 'Contract law: the cases you will be asked about', course: 'Law of Contracts' },
  },
  {
    portal: 'management', course: 'BBA', department: 'Marketing',
    junior: { name: 'Sanya Kapadia', email: at('sanya'), year: 1 }, senior: { name: 'Varun Kelkar', email: at('varun'), year: 3, headline: 'Ran the college fest budget and lived' },
    posts: [{ by: 'senior', audience: 'everyone', category: 'general', content: 'Fest sponsorship team is open to every course. If you can write a clear email, you are already ahead of most of us.' }],
    notes: { title: 'Marketing basics, with local examples', course: 'Principles of Marketing' },
  },
  {
    portal: 'arts', course: 'B.Com', department: 'Commerce',
    junior: { name: 'Joel Fernandes', email: at('joel'), year: 1 }, senior: { name: 'Divya Nambiar', email: at('divya'), year: 3, headline: 'Three campus interviews, one offer, many opinions' },
    posts: [{ by: 'junior', audience: 'everyone', category: 'ask', content: 'Is anyone else doing CA Foundation next to their degree? Looking for two people to study with, any college.', reply: 'In. Evenings only, my mornings belong to sleep.' }],
    notes: { title: 'Financial accounting: past papers with answers', course: 'Financial Accounting' },
  },
  {
    portal: 'general', course: 'Four-year degree', department: 'Design',
    junior: { name: 'Tenzin Dorji', email: at('tenzin'), year: 1 }, senior: { name: 'Maya Chatterjee', email: at('maya'), year: 4, headline: 'Portfolio reviews, kindly' },
    posts: [{ by: 'senior', audience: 'everyone', category: 'general', content: 'Free poster for one club this month, any subject, any college. I need the practice and you need a better poster.' }],
    notes: { title: 'Typography for people who fear it', course: 'Visual Communication' },
  },
];
/** The place as `npm run seed` has it: among the other colleges, so that a shared feed can be tried out. */
export async function seedUniversity(password: string): Promise<void> {
  await Institute.updateOne(
    { key: DEMO_UNIVERSITY },
    { $set: { name: DEMO_UNIVERSITY, openSignup: false, plan: 'pilot', status: 'active', demo: false, feed: 'platform', apps: { student: true, alumni: false } }, $setOnInsert: { key: DEMO_UNIVERSITY, slug: 'demo-university' } },
    { upsert: true }
  );
  institutes.forget();
  await seedFields(password);
}

/** The twelve of them, at a college that is there already. Everything they wrote or shared is cleared with their accounts, by `clearDemo`. */
export async function seedFields(password: string, accounts = new Accounts()): Promise<void> {
  for (const [index, { portal, course, department, posts, notes, ...pair }] of PAIRS.entries()) {
    const { examples, terms, sessions, tracks } = portalOf(portal);
    const add = async ({ name, email, year }: { name: string; email: string; year: number }, more: object) => {
      const same = await accounts.replacing(idOf(email));
      return User.create({ ...same, name, email, password, campus: DEMO_UNIVERSITY, ...place({ portal, course, department, years: 4, year }), onboardedAt: new Date(), honorCodeAcceptedAt: new Date(), leaderboardOptIn: true, points: 60 + index * 15, ...more });
    };
    const junior = await add(pair.junior, { role: 'student', bio: examples.bio });
    const senior = await add(pair.senior, { role: 'mentor', bio: examples.seniorBio, mentorProfile: { acceptingBookings: true, offers: [...sessions], weeklyCapacity: 3, headline: pair.senior.headline, companies: [] } });
    const people = { junior, senior };
    for (const [n, { by, reply, ...post }] of posts.entries()) {
      const { _id, audience } = await Post.create({ ...post, campus: DEMO_UNIVERSITY, portal, author: people[by]._id, batch: people[by].batch, createdAt: new Date(Date.now() - (index * 3 + n * 7 + 5) * HOUR) });
      if (reply) await addReply({ _id, campus: DEMO_UNIVERSITY, audience }, String(people[by === 'junior' ? 'senior' : 'junior']._id), reply);
    }
    await Resource.create({ campus: DEMO_UNIVERSITY, portal, author: senior._id, title: notes.title, course: notes.course, term: terms[1], kind: 'class_notes', fileUrl: 'https://example.com/notes.pdf', fileName: 'notes.pdf', fileType: 'pdf', fileSize: 900_000, tags: [tracks[0]], honorCodeAffirmed: true });
    const startAt = on(2 + (index % 3), 17 + index);
    await InterviewSlot.create({ campus: DEMO_UNIVERSITY, mentor: senior._id, startAt, endAt: new Date(startAt.getTime() + 45 * 60_000), sessionType: sessions[0], notes: examples.hostNote, meetingLink: 'https://meet.google.com/seed-demo-room', status: 'available' });
  }
}
