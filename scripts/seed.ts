/**
 * Seeds a demonstrable campus.
 *
 * The core loop needs both sides of a marketplace to be visible, so an empty
 * database makes the product impossible to evaluate. This creates one campus
 * with seniors who have published slots, juniors who have booked some, a
 * resource library, a competition calendar, and a feed with real threads.
 *
 *   npm run seed          # wipes the seeded campus and rebuilds it
 *
 * Every account uses the same password, printed at the end. For a database that
 * is not on this machine, choose it with SEED_PASSWORD.
 */

import './load-env';
import mongoose from 'mongoose';
import connectDB from '@campus/core/mongodb';
import User from '@campus/core/models/User';
import InterviewSlot from '@campus/core/models/InterviewSlot';
import Task from '@campus/core/models/Task';
import Resource from '@campus/core/models/Resource';
import Post, { type IPost } from '@campus/core/models/Post';
import CaseComp from '@campus/core/models/CaseComp';
import LedgerEntry from '@campus/core/models/LedgerEntry';
import Notification from '@campus/core/models/Notification';
import Report from '@campus/core/models/Report';
import Application from '@campus/core/models/Application';
import { companyKeyOf } from '@campus/core/company';
import InterviewQuestion from '@campus/core/models/InterviewQuestion';
import Job from '@campus/core/models/Job';
import Whisper from '@campus/core/models/Whisper';
import Offer from '@campus/core/models/Offer';
import Bounty from '@campus/core/models/Bounty';
import StudyRoom from '@campus/core/models/StudyRoom';
import RoomMessage from '@campus/core/models/RoomMessage';
import Contact from '@campus/core/models/Contact';
import PlacementSeason from '@campus/core/models/PlacementSeason';
import CompanyVisit, { type ICompanyVisit } from '@campus/core/models/CompanyVisit';
import AiUsage from '@campus/core/models/AiUsage';
import AiQuotaCounter from '@campus/core/models/AiQuotaCounter';
import RateWindow from '@campus/core/models/RateWindow';
import { campusMonthly, monthKey } from '@campus/core/ai-usage/quotas';
import Message from '@campus/core/models/Message';
import { CLASSMATE_EMAILS, clearPrep, seedPrep } from './seed-prep';
import { demoPassword } from './demo-password';
import { ALUMNI_EMAILS, clearAlumni, seedAlumni } from './seed-alumni';
import { zonedParts, zonedTime, dayKey, startOfWeek } from '@campus/core/time';
import { place } from '@campus/core/portals/studies';
import { clearDemo } from './demo/clear';
import { seedUniversity } from './seed-fields';
import { deletePosts } from '@campus/core/feed/discussion';
import { PostReply, type IPostReply } from '@campus/core/models/Discussion';
import { addToWeek } from '@campus/core/league/week';
import { sendMessage } from '@campus/core/messaging/conversations';
import Conversation from '@campus/core/models/Conversation';
import WeekScore from '@campus/core/models/WeekScore';
import LeagueTable from '@campus/core/models/LeagueTable';
import CollegeUnit from '@campus/core/models/CollegeUnit';
import LessonStat from '@campus/core/models/LessonStat';

const CAMPUS = 'IIM Ahmedabad';
const mba = (year: number) => place({ portal: 'management', course: 'MBA', department: '', years: 2, year });
const BATCH = mba(1).batch;
const PASSWORD = demoPassword('SEED_PASSWORD', 'seedpassword123');
const STAFF_EMAIL = 'placements@iima.ac.in';
const ADMIN_EMAIL = 'admin@iima.ac.in';
/** One person on another campus, to prove the campus boundary holds (e2e/isolation.spec.ts). */
const OUTSIDER_EMAIL = 'rohan@iimb.ac.in';
/** Signed up as an alum; no admin has confirmed it yet. */
const ALUM_EMAIL = 'kabir@iima.ac.in';

const DAY = 86_400_000;
const HOUR = 3_600_000;

/**
 * Days from now, at a given hour on the *campus* clock. Using the process's
 * local time put a 7 PM session at 12:30 AM IST on a UTC machine.
 */
function at(daysFromNow: number, hour: number, minute = 0): Date {
  const today = zonedParts(new Date());
  return zonedTime({ year: today.year, month: today.month, day: today.day + daysFromNow, hour, minute });
}

const SENIORS = [
  {
    name: 'Ananya Raghavan',
    email: 'ananya@iima.ac.in',
    headline: 'Consulting summers · blunt about resumes',
    companies: ['McKinsey'],
    specializations: ['Consulting', 'Analytics'],
    bio: 'Second year, consulting summers. I will push on your structuring until it holds up. Bring a resume you have actually sent somewhere.',
    karma: 720,
    hosted: 14,
  },
  {
    name: 'Rohit Menon',
    email: 'rohit@iima.ac.in',
    headline: 'Product · ex-engineer, so I know the pivot story',
    companies: ['Flipkart'],
    specializations: ['Product', 'Analytics'],
    bio: 'Made the engineering-to-product jump. Happy to talk through how to tell that story without sounding rehearsed.',
    karma: 410,
    hosted: 8,
  },
  {
    name: 'Priya Deshmukh',
    email: 'priya@iima.ac.in',
    headline: 'Marketing · brand and consumer goods',
    companies: ['Unilever'],
    specializations: ['Marketing', 'General Management'],
    bio: 'Consumer goods summers. I run marketing PIs the way they actually run them — including the questions nobody prepares for.',
    karma: 560,
    hosted: 11,
  },
  {
    name: 'Karthik Iyer',
    email: 'karthik@iima.ac.in',
    headline: 'Finance · IB summers, will be direct',
    companies: ['Goldman Sachs'],
    specializations: ['Finance'],
    bio: 'Investment banking summers. Technicals, valuation, and the fit questions people underestimate.',
    karma: 300,
    hosted: 6,
  },
];

const JUNIORS = [
  { name: 'Sneha Kulkarni', email: 'sneha@iima.ac.in', specializations: ['Consulting'] },
  { name: 'Arjun Bhatia', email: 'arjun@iima.ac.in', specializations: ['Finance', 'Analytics'] },
  { name: 'Meera Nair', email: 'meera@iima.ac.in', specializations: ['Marketing'] },
  { name: 'Devansh Shah', email: 'devansh@iima.ac.in', specializations: ['Product'] },
  { name: 'Tanvi Rao', email: 'tanvi@iima.ac.in', specializations: ['Consulting', 'Sustainability'] },
];

type SeedPost = Pick<IPost, 'author' | 'content' | 'category' | 'commentCount' | 'createdAt' | 'resolvedAt'> & { comments?: Array<Pick<IPostReply, 'author' | 'content' | 'markedUseful' | 'createdAt'>> };

async function seed() {
  await connectDB();
  console.log(`Connected to ${mongoose.connection.name}`);

  const emails = [...SENIORS, ...JUNIORS].map((person) => person.email).concat(STAFF_EMAIL, ADMIN_EMAIL, OUTSIDER_EMAIL, ALUM_EMAIL, ...CLASSMATE_EMAILS, ...ALUMNI_EMAILS);

  // Scoped to the seeded campus so a shared database is not destroyed.
  const existing = await User.find({ email: { $in: emails } }).select('_id').lean();
  const existingIds = existing.map((user) => user._id);

  if (existingIds.length > 0) {
    console.log(`Clearing ${existingIds.length} existing seed accounts and their data…`);
    await Promise.all([
      InterviewSlot.deleteMany({ mentor: { $in: existingIds } }),
      Task.deleteMany({ user: { $in: existingIds } }),
      Resource.deleteMany({ author: { $in: existingIds } }),
      Post.find({ author: { $in: existingIds } }).distinct('_id').then(deletePosts),
      PostReply.deleteMany({ author: { $in: existingIds } }),
      LedgerEntry.deleteMany({ user: { $in: existingIds } }),
      WeekScore.deleteMany({ user: { $in: existingIds } }),
      LeagueTable.deleteMany({ campus: CAMPUS }),
      CollegeUnit.deleteMany({ campus: CAMPUS }),
      LessonStat.deleteMany({ campus: CAMPUS }),
      Conversation.deleteMany({ people: { $in: existingIds } }),
      Notification.deleteMany({ user: { $in: existingIds } }),
      Report.deleteMany({ reporter: { $in: existingIds } }),
      Application.deleteMany({ user: { $in: existingIds } }),
      InterviewQuestion.deleteMany({ contributor: { $in: existingIds } }),
      Job.deleteMany({ author: { $in: existingIds } }),
      Whisper.deleteMany({ author: { $in: existingIds } }),
      Bounty.deleteMany({ owner: { $in: existingIds } }),
      Contact.deleteMany({ owner: { $in: existingIds } }),
      AiUsage.deleteMany({ user: { $in: existingIds } }),
      Message.deleteMany({ $or: [{ sender: { $in: existingIds } }, { receiver: { $in: existingIds } }] }),
      StudyRoom.deleteMany({ createdBy: { $in: existingIds } }),
      RoomMessage.deleteMany({ author: { $in: existingIds } }),
      User.deleteMany({ _id: { $in: existingIds } }),
    ]);
  }
  // Whatever was being counted starts again, or a few runs in an hour would be refused as guessing.
  await RateWindow.deleteMany({});
  await clearPrep(CAMPUS, existingIds);
  await clearAlumni();
  await clearDemo();
  await CaseComp.deleteMany({ source: 'curated' });
  // Offers carry no author by design, so the only handle on seeded ones is the
  // campus. This is a development seed for a demo campus; never run it against
  // a database holding that campus's real reports.
  await Offer.deleteMany({ campus: CAMPUS });
  await PlacementSeason.deleteMany({ campus: CAMPUS });
  await CompanyVisit.deleteMany({ campus: CAMPUS });

  /*
   * Created one at a time rather than with insertMany, because the password
   * hashing hook is a `pre('save')` middleware that insertMany bypasses — the
   * accounts would be written with plaintext passwords that never match.
   */
  const seniors = [];
  for (const [index, person] of SENIORS.entries()) {
    seniors.push(
      await User.create({
        name: person.name,
        email: person.email,
        password: PASSWORD,
        campus: CAMPUS,
        ...mba(2),
        role: index === 0 ? 'moderator' : 'mentor',
        bio: person.bio,
        specializations: person.specializations,
        mentorProfile: {
          acceptingBookings: true,
          offers: ['mock_interview', 'resume_review', 'general_qa'],
          weeklyCapacity: 4,
          headline: person.headline,
          companies: person.companies,
        },
        karma: person.karma,
        points: 180 + index * 40,
        streak: 12 - index * 2,
        longestStreak: 24 - index,
        // Checked in yesterday, so the seeded streak carries on rather than resetting.
        lastCheckInAt: at(-1, 21),
        sessionsHosted: person.hosted,
        mentorRating: { sum: person.hosted * 4.6, count: person.hosted },
        leaderboardOptIn: true,
        badges: person.hosted >= 5 ? ['first_mock', 'mocks_hosted_5'] : ['first_mock'],
        honorCodeAcceptedAt: new Date(),
        onboardedAt: new Date(),
      })
    );
  }

  const juniors: Array<{ _id: mongoose.Types.ObjectId; name: string }> = [];
  for (const [index, person] of JUNIORS.entries()) {
    juniors.push(
      await User.create({
        name: person.name,
        email: person.email,
        password: PASSWORD,
        campus: CAMPUS,
        ...mba(1),
        role: 'student',
        specializations: person.specializations,
        points: 90 + index * 25,
        karma: index * 15,
        streak: 5 + index,
        longestStreak: 9 + index,
        // Checked in yesterday, so the seeded streak carries on rather than resetting.
        lastCheckInAt: at(-1, 21),
        sessionsAttended: index % 3,
        leaderboardOptIn: index % 2 === 0,
        honorCodeAcceptedAt: index < 3 ? new Date() : undefined,
        onboardedAt: new Date(),
      })
    );
  }

  /*
   * A placement-office account. Deliberately not a moderator: staff read the
   * campus report and moderate nothing, and the two permissions are separate
   * so granting one cannot grant the other.
   */
  const staff = await User.create({
    name: 'Placement Office',
    email: STAFF_EMAIL,
    password: PASSWORD,
    campus: CAMPUS,
    ...mba(2),
    batch: 'Staff',
    role: 'placement_office',
    bio: 'Institute placement cell.',
    leaderboardOptIn: false,
    onboardedAt: new Date(),
  });

  console.log(
    `Created ${seniors.length} seniors, ${juniors.length} juniors, and 1 staff account (${staff.email}).`
  );

  // An institute admin: manages people, roles, and the competition calendar.
  await User.create({
    name: 'Campus Admin',
    email: ADMIN_EMAIL,
    password: PASSWORD,
    campus: CAMPUS,
    ...mba(2),
    batch: 'Staff',
    role: 'admin',
    bio: 'Institute administrator.',
    leaderboardOptIn: false,
    onboardedAt: new Date(),
  });

  await User.create({
    name: 'Kabir Anand',
    email: ALUM_EMAIL,
    password: PASSWORD,
    campus: CAMPUS,
    ...mba(2),
    batch: '2019-21',
    role: 'alumni',
    bio: 'Batch of 2021. Happy to refer people I have spoken to.',
    leaderboardOptIn: false,
    onboardedAt: new Date(),
  });

  await User.create({
    name: 'Rohan Iyer',
    email: OUTSIDER_EMAIL,
    password: PASSWORD,
    campus: 'IIM Bangalore',
    ...mba(1),
    role: 'student',
    leaderboardOptIn: true,
    honorCodeAcceptedAt: new Date(),
    onboardedAt: new Date(),
  });

  // A second college, with someone in every field of study.
  await seedUniversity(PASSWORD);
  console.log('Created Demo University, with two people in every field.');

  // The alumni app, so there is something to see at `npm run dev:alumni`.
  await seedAlumni(PASSWORD);

  // ── Slots: a mix of open, booked, and completed with real feedback ────────
  const slots = [];

  for (const [index, mentor] of seniors.entries()) {
    // Two open slots each, spread across the coming week.
    for (const offset of [2 + index, 5 + index]) {
      const startAt = at(offset, 18 + (index % 3));
      slots.push({
        mentor: mentor._id,
        campus: CAMPUS,
        startAt,
        endAt: new Date(startAt.getTime() + 45 * 60_000),
        sessionType: index % 2 === 0 ? 'mock_interview' : 'resume_review',
        notes:
          index % 2 === 0
            ? 'Bring a resume you have actually submitted. I will run a full PI and stop you where a panel would.'
            : 'Send nothing in advance — we will read it together and rewrite two bullets live.',
        meetingLink: 'https://meet.google.com/seed-demo-room',
        status: 'available',
      });
    }
  }

  // One confirmed booking, so the "my bookings" view is not empty.
  const bookedStart = at(1, 19);
  slots.push({
    mentor: seniors[0]._id,
    campus: CAMPUS,
    startAt: bookedStart,
    endAt: new Date(bookedStart.getTime() + 45 * 60_000),
    sessionType: 'mock_interview',
    notes: 'Full consulting PI. Expect a case and a why-consulting that I will not let you rehearse.',
    meetingLink: 'https://meet.google.com/seed-demo-room',
    status: 'booked',
    bookedBy: juniors[0]._id,
    bookedAt: new Date(Date.now() - 2 * DAY),
    bookingNote:
      'Targeting consulting. I fall apart on guesstimates and my "why MBA" still sounds scripted.',
  });

  // One completed session carrying both sides of the rubric.
  const doneStart = at(-3, 18);
  slots.push({
    mentor: seniors[2]._id,
    campus: CAMPUS,
    startAt: doneStart,
    endAt: new Date(doneStart.getTime() + 45 * 60_000),
    sessionType: 'mock_interview',
    notes: 'Marketing PI.',
    meetingLink: 'https://meet.google.com/seed-demo-room',
    status: 'completed',
    bookedBy: juniors[2]._id,
    bookedAt: new Date(Date.now() - 6 * DAY),
    completedAt: new Date(doneStart.getTime() + HOUR),
    bookingNote: 'Marketing roles, mostly consumer goods. Nervous about brand-positioning questions.',
    mentorFeedback: {
      scores: new Map([
        ['preparedness', 4],
        ['structure', 3],
        ['communication', 4],
        ['depth', 3],
      ]),
      comments:
        'Strong on the brand you chose and you clearly read up on the category. Where it fell over: every answer started with a story and got to the point about ninety seconds late. Lead with the answer, then justify it. Also, when I asked why that positioning over the obvious alternative, you defended rather than compared — compare.',
      submittedAt: new Date(doneStart.getTime() + 2 * HOUR),
    },
    menteeFeedback: {
      scores: new Map([
        ['usefulness', 5],
        ['candour', 5],
        ['preparedness', 4],
      ]),
      comments:
        'Genuinely the most useful forty-five minutes of my term. She did not soften anything, which is exactly what I needed two weeks out. The point about leading with the answer has already changed how I write my prep notes.',
      submittedAt: new Date(doneStart.getTime() + 3 * HOUR),
    },
  });

  await InterviewSlot.insertMany(slots);
  console.log(`Created ${slots.length} slots.`);

  // ── Resources ────────────────────────────────────────────────────────────
  const resources = [
    {
      author: seniors[2]._id,
      title: 'Marketing Management — complete term notes',
      description:
        'Every session up to the endterm, including the two cases she actually tested on. Cleaned up after the exam.',
      course: 'Marketing Management',
      professor: 'Prof. Iyer',
      term: 'Term II',
      kind: 'class_notes',
      fileType: 'pdf',
      fileSize: 4_200_000,
      tags: ['endterm', 'cases', 'frameworks'],
      upvoteCount: 63,
      downloads: 214,
    },
    {
      author: seniors[3]._id,
      title: 'Corporate Finance — past papers, 2021 to 2024',
      description:
        'Four years of endterms with worked solutions for the numericals. Questions repeat more than you would think.',
      course: 'Corporate Finance',
      professor: 'Prof. Banerjee',
      term: 'Term III',
      kind: 'past_paper',
      fileType: 'pdf',
      fileSize: 8_100_000,
      tags: ['past-papers', 'valuation', 'numericals'],
      upvoteCount: 91,
      downloads: 340,
    },
    {
      author: seniors[0]._id,
      title: 'Guesstimate patterns that actually come up',
      description:
        'Twelve guesstimates from real consulting PIs at this campus, with the structure that worked and the one that did not.',
      course: 'Placement Prep',
      professor: '',
      term: 'Term II',
      kind: 'summary',
      fileType: 'pdf',
      fileSize: 1_400_000,
      tags: ['consulting', 'guesstimates', 'interviews'],
      upvoteCount: 128,
      downloads: 502,
    },
    {
      author: seniors[1]._id,
      title: 'Operations Management — session slides',
      description: 'Circulated deck, reordered to match the way the course was actually taught.',
      course: 'Operations Management',
      professor: 'Prof. Kulkarni',
      term: 'Term I',
      kind: 'slide_deck',
      fileType: 'pptx',
      fileSize: 12_600_000,
      tags: ['slides', 'supply-chain'],
      upvoteCount: 34,
      downloads: 97,
    },
  ];

  await Resource.insertMany(
    resources.map((resource) => ({
      ...resource,
      portal: 'management' as const,
      campus: CAMPUS,
      fileUrl: 'https://drive.google.com/file/d/seed-demo-resource/view',
      fileName: `${resource.title}.${resource.fileType}`,
      honorCodeAffirmed: true,
    }))
  );
  console.log(`Created ${resources.length} resources.`);

  // ── Competitions ─────────────────────────────────────────────────────────
  await CaseComp.insertMany([
    ...([
      ['Demo Open Hackathon', 'Demo University', 'hackathon', 'Thirty-six hours, any language, any department. Mentors on the floor all night.', '2 to 4 members', 'Any student', 9],
      ['Demo National Moot', 'Demo University', 'moot', 'A constitutional problem, two rounds and a bench that has read your memorial.', '3 members', 'Law students', 14],
      ['Demo Medical Quiz', 'Demo University', 'quiz', 'Preclinical and clinical rounds. Buzzers, no mercy.', '2 members', 'Medical and health students', 7],
      ['Demo Student Research Meet', 'Demo University', 'research', 'Ten minutes to present your work to people from other subjects.', 'Individual', 'Any student', 21],
    ] as const).map(([title, host, category, description, teamSize, eligibility, days]) => ({
      title, host, category, description, teamSize, eligibility, registrationDeadline: at(days, 23, 59), eventDate: at(days + 14, 9), prizePool: '', url: 'https://example.com/demo', source: 'curated', campuses: [],
    })),
    {
      title: 'Nestlé Ideas Cup 2026',
      host: 'Nestlé India',
      description:
        'Consumer goods case challenge. National finals in Gurgaon, with PPI opportunities for finalists.',
      category: 'marketing',
      registrationDeadline: at(11, 23, 59),
      eventDate: at(28, 9),
      prizePool: '₹5,00,000',
      teamSize: '3 members',
      eligibility: 'First-year MBA/PGDM students',
      url: 'https://example.com/nestle-ideas-cup',
      source: 'curated',
      campuses: [],
    },
    {
      title: 'Bain Business Case Challenge',
      host: 'Bain & Company',
      description:
        'Strategy case competition. Finalists interview directly for summer internship roles.',
      category: 'consulting',
      registrationDeadline: at(6, 23, 59),
      eventDate: at(20, 9),
      prizePool: '₹3,00,000 + PPI',
      teamSize: '2-3 members',
      eligibility: 'First-year students only',
      url: 'https://example.com/bain-case-challenge',
      source: 'curated',
      campuses: [],
    },
    {
      title: 'Deutsche Bank Quant Challenge',
      host: 'Deutsche Bank',
      description: 'Quantitative finance and markets simulation, run over a single weekend.',
      category: 'finance',
      registrationDeadline: at(19, 23, 59),
      prizePool: '₹2,00,000',
      teamSize: '2 members',
      eligibility: 'All years',
      url: 'https://example.com/db-quant',
      source: 'curated',
      campuses: [],
    },
    {
      title: 'Godrej LOUD',
      host: 'Godrej Industries',
      description:
        'Pitch a personal dream rather than a business case. Winners get funding and a summer internship.',
      category: 'general',
      registrationDeadline: at(3, 23, 59),
      prizePool: '₹1,50,000 + internship',
      teamSize: 'Individual',
      eligibility: 'First-year students',
      url: 'https://example.com/godrej-loud',
      source: 'curated',
      campuses: [],
    },
  ]);
  console.log('Created 4 competitions.');

  // ── Tasks ────────────────────────────────────────────────────────────────
  const tasks = [
    {
      user: juniors[0]._id,
      title: 'Marketing case submission',
      course: 'Marketing Management',
      type: 'assignment',
      priority: 'high',
      dueAt: at(1, 23, 59),
    },
    {
      user: juniors[0]._id,
      title: 'Read business news',
      type: 'daily',
      priority: 'medium',
      recurrence: 'daily',
      isTemplate: true,
    },
    {
      user: juniors[0]._id,
      title: 'Finance problem set 4',
      course: 'Corporate Finance',
      type: 'assignment',
      priority: 'medium',
      dueAt: at(4, 23, 59),
    },
    {
      user: juniors[0]._id,
      title: 'Stats quiz revision',
      course: 'Quantitative Methods',
      type: 'exam',
      priority: 'high',
      dueAt: at(-1, 23, 59),
    },
    {
      user: juniors[0]._id,
      title: 'Ops reading — chapters 4 and 5',
      course: 'Operations Management',
      type: 'assignment',
      priority: 'low',
      status: 'completed',
      completedAt: new Date(Date.now() - DAY),
      completedOnTime: true,
      dueAt: at(-2, 23, 59),
    },
  ];

  await Task.insertMany(tasks);
  console.log(`Created ${tasks.length} tasks for ${JUNIORS[0].name}.`);

  // ── Feed ─────────────────────────────────────────────────────────────────
  const posts: SeedPost[] = [
    {
      author: juniors[1]._id,
      content:
        'Does anyone actually understand what Prof. Banerjee wants in the WACC question, or are we all just guessing consistently enough that it looks like understanding?',
      category: 'ask',
      comments: [
        {
          author: seniors[3]._id,
          content:
            'He wants the assumptions stated before the number. Half the marks are for saying which cost of equity model you picked and why. The arithmetic is almost incidental.',
          markedUseful: true,
          createdAt: new Date(Date.now() - 20 * HOUR),
        },
        {
          author: juniors[3]._id,
          content: 'This would have saved me eleven marks last term.',
          markedUseful: false,
          createdAt: new Date(Date.now() - 18 * HOUR),
        },
      ],
      commentCount: 2,
      resolvedAt: new Date(Date.now() - 17 * HOUR),
      createdAt: new Date(Date.now() - DAY),
    },
    {
      author: seniors[0]._id,
      content:
        'Opening four mock interview slots for next week. Consulting-focused, forty-five minutes each, and I will be direct rather than encouraging. If you want someone to tell you it went well, book somebody else.',
      category: 'general',
      commentCount: 0,
      createdAt: new Date(Date.now() - 8 * HOUR),
    },
    {
      author: juniors[4]._id,
      content:
        'Reminder that the Godrej LOUD deadline is in three days and it is a single individual pitch, not a team case. Genuinely the lowest-effort-to-upside thing on the calendar right now.',
      category: 'event',
      commentCount: 0,
      createdAt: new Date(Date.now() - 4 * HOUR),
    },
    {
      author: juniors[2]._id,
      content:
        'Did a mock with Priya yesterday. Came out slightly demolished and with the clearest set of notes I have had all term. Recommend, if you can take it.',
      category: 'general',
      commentCount: 0,
      createdAt: new Date(Date.now() - 2 * HOUR),
    },
  ];

  for (const post of posts) {
    const { author, content, category, commentCount, createdAt, resolvedAt } = post;
    const { _id } = await Post.create({ author, content, category, commentCount, createdAt, resolvedAt, campus: CAMPUS, portal: 'management', batch: BATCH, links: [] });
    await PostReply.insertMany((post.comments ?? []).map((reply) => ({ ...reply, post: _id, campus: CAMPUS })));
  }
  console.log(`Created ${posts.length} posts.`);

  // ── Placement pipeline ───────────────────────────────────────────────────
  const bainRounds = [
    { type: 'shortlist', outcome: 'cleared', offsetDays: -21, questionsLogged: 0 },
    { type: 'case', outcome: 'cleared', offsetDays: -9, questionsLogged: 2 },
    { type: 'final', outcome: 'pending', offsetDays: 4, questionsLogged: 0 },
  ] as const;

  const pipelines = [
    {
      user: juniors[0]._id,
      company: 'Bain & Company',
      role: 'Associate Consultant — Summer Internship',
      track: 'consulting',
      source: 'campus',
      stage: 'in_process',
      appliedAt: new Date(Date.now() - 24 * DAY),
      rounds: bainRounds.map((round) => ({
        type: round.type,
        label: '',
        scheduledAt: at(round.offsetDays, 10),
        outcome: round.outcome,
        notes: '',
        questionsLogged: round.questionsLogged,
        completedAt: round.outcome === 'pending' ? undefined : at(round.offsetDays, 11),
        intelPromptedAt: round.questionsLogged > 0 ? at(round.offsetDays, 12) : undefined,
      })),
    },
    {
      user: juniors[0]._id,
      company: 'Asian Paints',
      role: 'Management Trainee — Sales',
      track: 'marketing',
      source: 'campus',
      stage: 'rejected',
      appliedAt: new Date(Date.now() - 30 * DAY),
      closedAt: new Date(Date.now() - 12 * DAY),
      rounds: [
        {
          type: 'group_discussion',
          label: '',
          scheduledAt: at(-14, 14),
          outcome: 'cleared',
          notes: '',
          questionsLogged: 1,
          completedAt: at(-14, 15),
          intelPromptedAt: at(-14, 16),
        },
        {
          type: 'hr',
          label: '',
          scheduledAt: at(-12, 11),
          outcome: 'rejected',
          notes: 'Fumbled the "why sales, not consulting" question. Fair enough.',
          questionsLogged: 1,
          completedAt: at(-12, 12),
          intelPromptedAt: at(-12, 13),
        },
      ],
    },
    {
      user: juniors[0]._id,
      company: 'Flipkart',
      role: 'APM — Summer Internship',
      track: 'product',
      source: 'campus',
      stage: 'applied',
      appliedAt: new Date(Date.now() - 3 * DAY),
      rounds: [],
    },
    {
      user: juniors[1]._id,
      company: 'Goldman Sachs',
      role: 'Investment Banking Summer Analyst',
      track: 'finance',
      source: 'campus',
      stage: 'offer',
      appliedAt: new Date(Date.now() - 40 * DAY),
      closedAt: new Date(Date.now() - 5 * DAY),
      rounds: [
        {
          type: 'aptitude',
          label: '',
          scheduledAt: at(-25, 10),
          outcome: 'cleared',
          notes: '',
          questionsLogged: 0,
          completedAt: at(-25, 12),
        },
        {
          type: 'technical',
          label: '',
          scheduledAt: at(-11, 15),
          outcome: 'cleared',
          notes: '',
          questionsLogged: 2,
          completedAt: at(-11, 16),
          intelPromptedAt: at(-11, 17),
        },
      ],
    },
  ];

  await Application.insertMany(
    pipelines.map((entry) => ({
      ...entry,
      campus: CAMPUS,
      companyKey: companyKeyOf(entry.company),
      notes: '',
    }))
  );
  console.log(`Created ${pipelines.length} tracked applications.`);

  // ── Interview intel ──────────────────────────────────────────────────────
  const intel = [
    {
      contributor: seniors[0]._id,
      company: 'Bain & Company',
      role: 'Associate Consultant',
      track: 'consulting',
      roundType: 'case',
      question:
        'A regional dairy cooperative has flat revenue for three years while the category grew 8%. Walk me through how you would find out why.',
      guidance:
        'Do not jump to a framework name. He wanted the split first — is it volume or price, then which channel, then which SKU. I started with "let me think about the 4Ps" and watched his face fall.',
      difficulty: 'brutal',
      askedAt: at(-190, 10),
      upvoteCount: 34,
      anonymous: false,
    },
    {
      contributor: seniors[0]._id,
      company: 'Bain & Company',
      role: 'Associate Consultant',
      track: 'consulting',
      roundType: 'case',
      question: 'Size the market for electric two-wheelers in tier-two Indian cities.',
      guidance:
        'Segmentation logic before arithmetic. Households, then two-wheeler penetration, then the electric share, then replacement cycle. He interrupted twice to ask why each number was reasonable — have a reason ready for every single one.',
      difficulty: 'standard',
      askedAt: at(-188, 11),
      upvoteCount: 41,
      anonymous: false,
    },
    {
      contributor: juniors[0]._id,
      company: 'Bain & Company',
      role: 'Associate Consultant',
      track: 'consulting',
      roundType: 'final',
      question:
        'Tell me about a time your analysis was right and nobody acted on it. What did you do next?',
      guidance:
        'This is a fit question wearing a case question costume. They are testing whether you sulk or re-frame. I talked about the analysis for two minutes and about the follow-up for twenty seconds — invert that ratio.',
      difficulty: 'standard',
      askedAt: at(-9, 11),
      upvoteCount: 12,
      anonymous: false,
    },
    {
      contributor: juniors[2]._id,
      company: 'Asian Paints',
      role: 'Management Trainee — Sales',
      track: 'marketing',
      roundType: 'hr',
      question: 'Why sales and not consulting, given everything on your resume points at consulting?',
      guidance:
        'They ask this at Asian Paints every single year and they can tell when the answer was written that morning. Have a real reason involving something you actually did, not a story about "wanting ground-level exposure".',
      difficulty: 'brutal',
      askedAt: at(-12, 12),
      upvoteCount: 27,
      anonymous: true,
    },
    {
      contributor: juniors[2]._id,
      company: 'Asian Paints',
      role: 'Management Trainee — Sales',
      track: 'marketing',
      roundType: 'group_discussion',
      question:
        'Should quick-commerce platforms be held to the same safety standards as physical retail?',
      guidance:
        'Twelve people, eight minutes. Getting in early mattered more than being right. The two who spoke last never got a word in regardless of what they had prepared.',
      difficulty: 'standard',
      askedAt: at(-14, 15),
      upvoteCount: 19,
      anonymous: false,
    },
    {
      contributor: seniors[3]._id,
      company: 'Goldman Sachs',
      role: 'Investment Banking Summer Analyst',
      track: 'finance',
      roundType: 'technical',
      question:
        'Two companies, identical EBITDA, one trades at twice the multiple. Give me five reasons, then tell me which is most likely.',
      guidance:
        'Listing five is the easy half. Committing to one and defending it is the actual test. Growth rate is usually the right answer for Indian mid-caps, but say why.',
      difficulty: 'standard',
      askedAt: at(-175, 15),
      upvoteCount: 38,
      anonymous: false,
    },
    {
      contributor: juniors[1]._id,
      company: 'Goldman Sachs',
      role: 'Investment Banking Summer Analyst',
      track: 'finance',
      roundType: 'technical',
      question: 'Walk me through a DCF for a company with negative free cash flow for four years.',
      guidance:
        'They are checking whether you understand terminal value or just memorised the formula. Be ready for "what if the terminal value is 90% of your valuation — is that a problem?" It is, and you should say so.',
      difficulty: 'brutal',
      askedAt: at(-11, 16),
      upvoteCount: 22,
      anonymous: false,
    },
    {
      contributor: seniors[1]._id,
      company: 'Flipkart',
      role: 'APM',
      track: 'product',
      roundType: 'case',
      question:
        'Returns on our fashion vertical are running at 30%. You have one quarter and no budget. What do you do?',
      guidance:
        'The constraint is the question. Anything requiring spend gets cut off immediately. Sizing guidance, better imagery, review prompts — the cheap levers are what they want to hear you reason about.',
      difficulty: 'standard',
      askedAt: at(-160, 14),
      upvoteCount: 29,
      anonymous: false,
    },
  ];

  await InterviewQuestion.insertMany(
    intel.map((entry) => ({
      ...entry,
      campus: CAMPUS,
      companyKey: companyKeyOf(entry.company),
      tags: [],
      verified: true,
      upvotes: [],
    }))
  );
  console.log(`Created ${intel.length} interview questions.`);

  // ── Campus opportunities ─────────────────────────────────────────────────
  // Ananya's post invites contact, which is what lets a junior message her —
  // the one route into a DM that does not need a completed session first.
  await Job.insertMany([
    {
      author: seniors[0]._id,
      campus: CAMPUS,
      title: 'Consult Club — case-prep buddies for the winter cohort',
      kind: 'club_role',
      org: '',
      description:
        'Pairing first-years for twice-weekly case practice through placement season. You get a partner, a question bank, and a senior who reviews one recorded case a fortnight. Message me if you want in.',
      commitment: 'light',
      link: '',
      invitesContact: true,
      closesAt: at(10, 23, 59),
      isActive: true,
    },
    {
      author: seniors[3]._id,
      campus: CAMPUS,
      title: 'TA for Corporate Finance — Term III',
      kind: 'teaching_assistant',
      org: '',
      description:
        'Prof. Mehta needs two TAs to run tutorials and grade problem sets. Strong Term I finance grade preferred. Paid at the institute rate.',
      commitment: 'moderate',
      link: '',
      invitesContact: false,
      closesAt: at(6, 17),
      isActive: true,
    },
    {
      author: seniors[1]._id,
      campus: CAMPUS,
      title: 'Live project: pricing a D2C subscription',
      kind: 'live_project',
      org: 'Early-stage consumer startup',
      description:
        'Six-week live project with a seed-stage founder. Customer interviews, a pricing test, and a final readout. Good story for product and marketing interviews.',
      commitment: 'moderate',
      link: '',
      invitesContact: true,
      isActive: true,
    },
  ]);

  // ── Whispers: three reviews each, so the averages publish ────────────────
  const whisperTargets = [
    {
      targetName: 'Prof. Mehta',
      targetType: 'professor' as const,
      reviews: [
        [4, 4, 4, 'Brutal on cold calls, but you leave actually understanding DCF. Do the readings.'],
        [5, 3, 4, 'Best teacher in the core. Office hours are where the real learning happens.'],
        [3, 5, 5, 'Grades hard and the problem sets eat your weekend. Worth it, mostly.'],
      ] as Array<[number, number, number, string]>,
    },
    {
      targetName: 'Marketing Management',
      targetType: 'course' as const,
      reviews: [
        [4, 2, 3, 'Case-heavy and fun. Class participation is a big chunk — speak early.'],
        [3, 2, 2, 'Light workload, but the group project depends entirely on who you get.'],
        [4, 3, 3, 'Good frameworks for summers interviews. The final is fair.'],
      ] as Array<[number, number, number, string]>,
    },
  ];
  const whisperRows = whisperTargets.flatMap((target) =>
    target.reviews.map(([rating, difficulty, workload, content], index) => ({
      author: juniors[index]._id,
      campus: CAMPUS,
      targetName: target.targetName,
      targetType: target.targetType,
      rating,
      difficulty,
      workload,
      content,
    }))
  );
  // `create`, not `insertMany`: the target key is set by a validate hook.
  for (const row of whisperRows) await Whisper.create(row);

  // ── Offer intel: five consulting reports, so that benchmark publishes ─────
  const offerRows = [
    { company: 'Bain & Company', role: 'Associate Consultant', baseSalary: 3_400_000 },
    { company: 'McKinsey & Company', role: 'Associate', baseSalary: 3_600_000 },
    { company: 'BCG', role: 'Associate', baseSalary: 3_500_000 },
    { company: 'Kearney', role: 'Consultant', baseSalary: 2_900_000 },
    { company: 'Accenture Strategy', role: 'Management Consultant', baseSalary: 2_600_000 },
  ].map((offer, index) => ({
    ...offer,
    companyKey: companyKeyOf(offer.company),
    campus: CAMPUS,
    location: index % 2 === 0 ? 'Mumbai' : 'Gurugram',
    signingBonus: index < 3 ? 300_000 : 0,
    offerType: 'full_time',
    track: 'consulting',
  }));
  offerRows.push(
    {
      company: 'Flipkart',
      companyKey: companyKeyOf('Flipkart'),
      role: 'Product Manager Intern',
      baseSalary: 200_000,
      campus: CAMPUS,
      location: 'Bengaluru',
      signingBonus: 0,
      offerType: 'internship',
      track: 'product',
    },
    {
      company: 'Hindustan Unilever',
      companyKey: companyKeyOf('Hindustan Unilever'),
      role: 'Marketing Intern',
      baseSalary: 175_000,
      campus: CAMPUS,
      location: 'Mumbai',
      signingBonus: 0,
      offerType: 'internship',
      track: 'marketing',
    }
  );
  await Offer.insertMany(offerRows);

  // ── Placement season: twelve days out, with a week of visits ──────────────
  await PlacementSeason.create({
    campus: CAMPUS,
    name: 'Summer placements',
    startsAt: at(12, 0),
    endsAt: at(19, 23, 59),
    audience: 'all',
    setBy: staff._id,
  });
  // `create`, not `insertMany`: the company key is set by a validate hook.
  const visits: Array<Pick<ICompanyVisit, 'company' | 'kind' | 'startsAt' | 'venue' | 'note'>> = [
    { company: 'Bain & Company', kind: 'talk', startsAt: at(1, 18), venue: 'Main auditorium', note: 'Bring questions about the Mumbai office.' },
    { company: 'Kearney', kind: 'test', startsAt: at(2, 10), venue: 'Computer lab 2', note: 'Ninety minutes, laptops provided.' },
    { company: 'Goldman Sachs', kind: 'talk', startsAt: at(3, 17, 30), venue: 'Seminar hall 4', note: '' },
    { company: 'Flipkart', kind: 'interviews', startsAt: at(5, 9), venue: 'Placement block', note: 'Shortlisted candidates only.' },
  ];
  await CompanyVisit.create(visits.map((visit) => ({ ...visit, campus: CAMPUS, addedBy: staff._id })));

  // ── A month of AI use, for the admin's usage view ─────────────────────────
  const aiUsage = await AiUsage.insertMany(
    [...juniors, ...seniors].slice(0, 7).map((person, index) => ({
      user: person._id,
      campus: CAMPUS,
      month: monthKey(),
      feature: (['interview', 'interview', 'roast', 'debrief'] as const)[index % 4],
      calls: 4 + ((index * 7) % 15),
      inputTokens: 9_000 + index * 2_300,
      outputTokens: 2_400 + index * 610,
    }))
  );
  await AiQuotaCounter.deleteMany({ key: { $regex: `^(person:(${existingIds.join('|') || '-'}):|campus:${CAMPUS}:)` } });
  const allowance = campusMonthly(0).window({ id: '', campus: CAMPUS }, new Date());
  await AiQuotaCounter.create({
    key: allowance.key,
    used: aiUsage.reduce((sum, row) => sum + row.calls, 0),
    expiresAt: allowance.resetsAt,
  });

  // ── The Syndicate ────────────────────────────────────────────────────────
  await Bounty.insertMany([
    {
      campus: CAMPUS,
      owner: juniors[1]._id,
      title: 'Mint + Economist annual subscription',
      description: 'One login, shared across four. Pay me over UPI once it fills.',
      totalCost: 7_200,
      slotsRequired: 4,
      slotsFilled: [juniors[1]._id, juniors[3]._id],
      category: 'subscription',
      status: 'open',
    },
    {
      campus: CAMPUS,
      owner: juniors[4]._id,
      title: 'Cab to the airport, Friday 6 AM',
      description: 'Innova from the main gate. Leaving at 6 sharp for the 8:40 flight.',
      totalCost: 1_800,
      slotsRequired: 3,
      slotsFilled: [juniors[4]._id],
      category: 'travel',
      status: 'open',
    },
  ]);

  // ── Study room with a short conversation ─────────────────────────────────
  const roomExpiry = new Date(Date.now() + 10 * HOUR);
  const room = await StudyRoom.create({
    title: 'Guesstimate grind before Bain',
    topic: 'Consulting',
    campus: CAMPUS,
    isGlobal: false,
    createdBy: juniors[0]._id,
    expiresAt: roomExpiry,
  });
  const roomLines: Array<[number, string]> = [
    [0, 'Doing 20-minute guesstimates back to back. Anyone want to swap prompts?'],
    [4, 'In. Give me one and I will give you the number of petrol pumps in Pune.'],
    [0, 'Daily cups of chai sold at IIMA. Go.'],
  ];
  await RoomMessage.insertMany(
    roomLines.map(([who, content], index) => ({
      room: room._id,
      author: juniors[who]._id,
      content,
      expiresAt: roomExpiry,
      createdAt: new Date(Date.now() - (roomLines.length - index) * 4 * 60_000),
    }))
  );

  // ── Black Book: Sneha's contacts, oldest follow-up first ─────────────────
  await Contact.insertMany(
    [
      { name: 'Rhea Kapoor', company: 'Bain & Company', role: 'Consultant · alum', status: 'warm', days: 21 },
      { name: 'Vikram Sethi', company: 'Kearney', role: 'Principal', status: 'cold', days: 9 },
      { name: 'Ananya Raghavan', company: 'McKinsey', role: 'Senior', status: 'advocate', days: 2 },
    ].map(({ days, ...contact }) => ({
      ...contact,
      companyKey: companyKeyOf(contact.company),
      owner: juniors[0]._id,
      campus: CAMPUS,
      notes: '',
      lastContactedAt: new Date(Date.now() - days * DAY),
    }))
  );

  // ── A DM thread, opened by the completed session between Priya and Meera ──
  const thread = [
    { from: juniors[2]._id, to: seniors[2]._id, days: 2, read: true, content: 'Thanks again for Tuesday. I rewrote my answers to lead with the point — could I send you two to look at?' },
    { from: seniors[2]._id, to: juniors[2]._id, days: 1, read: false, content: 'Send them over. Keep each under 90 seconds spoken and I will mark where I would have interrupted.' },
  ];
  for (const { from, to, days, read, content } of thread) {
    const { _id } = await sendMessage(String(from), String(to), content);
    const at = new Date(Date.now() - days * DAY);
    await Message.collection.updateOne({ _id }, { $set: { createdAt: at, read } });
    await Conversation.updateOne({ people: { $all: [from, to] } }, { $set: { 'last.at': at, ...(read ? { [`unread.${String(to)}`]: 0 } : {}) } });
  }

  // ── One report about a person, so the suspend path is demonstrable ───────
  await Report.create({
    reporter: juniors[3]._id,
    campus: CAMPUS,
    targetType: 'user',
    target: juniors[4]._id,
    reason: 'spam',
    detail: 'Posting the same referral-for-money message in every room.',
  });

  console.log('Created opportunities, whispers, offers, splits, a study room, contacts, and a DM thread.');

  // ── A week of activity, so the weekly league has a podium ────────────────
  // Spread from Monday to now; amounts differ so the ranking is not a tie.
  const weekStart = startOfWeek();
  const elapsed = Math.max(1, Date.now() - weekStart.getTime());
  const leagueRows: Array<Record<string, unknown>> = [];
  // Sneha (juniors[0]) is left out so the demo account starts the day at zero
  // and the daily-goal celebration can be seen.
  const competitors = [...seniors, juniors[2], juniors[4]];
  competitors.forEach((person, personIndex) => {
    const sessions = 3 + ((personIndex * 5) % 7);
    for (let i = 0; i < sessions; i += 1) {
      const at = new Date(weekStart.getTime() + (elapsed * (i + 0.5)) / (sessions + 1));
      leagueRows.push({
        user: person._id,
        action: i % 2 === 0 ? 'task_completed' : 'post_created',
        track: 'points',
        amount: 6 + ((personIndex * 13 + i * 7) % 19),
        entityType: 'seed',
        entity: new mongoose.Types.ObjectId(),
        day: dayKey(at),
        createdAt: at,
      });
    }
  });
  await LedgerEntry.insertMany(leagueRows);
  for (const row of leagueRows) await addToWeek(row.user as mongoose.Types.ObjectId, row.amount as number, row.createdAt as Date);

  await seedPrep(CAMPUS, juniors, seniors, PASSWORD);
  console.log('Created two CVs, three group practices, two flashcard decks and six weeks of readiness figures.');

  console.log('\n─────────────────────────────────────────');
  console.log('Seed complete.\n');
  console.log(`Campus:   ${CAMPUS}`);
  console.log(`Password: ${PASSWORD}   (every account)\n`);
  console.log(`Placement office:  ${STAFF_EMAIL}   (campus report)`);
  console.log(`Campus admin:      ${ADMIN_EMAIL}   (admin console)`);
  console.log(`Unconfirmed alum:  ${ALUM_EMAIL}   (cannot post referrals until an admin confirms)`);
  console.log(`Another campus:    ${OUTSIDER_EMAIL}   (IIM Bangalore — sees none of the above)`);
  console.log(`Senior/moderator:  ${SENIORS[0].email}`);
  console.log(`Senior (mentor):   ${SENIORS[2].email}`);
  console.log(`Junior (busiest):  ${JUNIORS[0].email}`);
  console.log(`Junior (has DMs):  ${JUNIORS[2].email}`);
  console.log('\nAlumni app (npm run dev:alumni):');
  console.log('Alumni office:     alumni@iima.ac.in   (list, approvals, email)');
  console.log('Alum:              nandini@example.com (2015, sees Farhan’s batch post)');
  console.log('Another college:   alumni@iimb.ac.in, leela@example.com');
  console.log('─────────────────────────────────────────\n');

  await mongoose.disconnect();
}

seed().catch(async (error) => {
  console.error('\nSeed failed:', error);
  await mongoose.disconnect().catch(() => undefined);
  process.exit(1);
});
