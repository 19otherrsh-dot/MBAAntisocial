import { semesters } from './semesters';
import type { Portal } from './types';

export const ENGINEERING: Portal = {
  id: 'engineering', name: 'Engineering and computing', short: 'Engineering', colour: '#0b63b8',
  promise: 'From your first lab to your first offer.',
  forWhom: 'For B.Tech, B.E., BCA, MCA, M.Tech and diploma students, in every branch.',
  highlights: [
    { title: 'Technical interviews, aloud', body: 'Work a problem on a whiteboard with a senior or your classmates, and hear how your thinking sounded.' },
    { title: 'Internships and off-campus, tracked', body: 'Coding tests, technical rounds and offers, with what each company asked your college.' },
    { title: 'GATE, projects and hackathons', body: 'Revision that comes back when you are about to forget, and contests that land on your task list.' },
  ],
  courses: [
    { name: 'B.Tech', years: 4 }, { name: 'B.E.', years: 4 }, { name: 'BCA', years: 3 }, { name: 'MCA', years: 2 },
    { name: 'M.Tech', years: 2 }, { name: 'B.Arch', years: 5 }, { name: 'Diploma', years: 3 }, { name: 'Dual degree', years: 5 },
  ],
  departments: [
    'Computer science', 'Information technology', 'AI and data science', 'Electronics and communication', 'Electrical', 'Mechanical',
    'Civil', 'Chemical', 'Biotechnology', 'Aerospace', 'Metallurgy and materials', 'Architecture',
  ],
  seniorFrom: 3,
  words: {
    careers: 'Internships and placements', employer: 'Company', anEmployer: 'a company', employers: 'Companies', contests: 'Hackathons and contests', contestsHint: 'Hackathons, coding contests and robotics',
    mocks: 'Mock Interviews', mocksHint: 'Book a senior for a technical mock', aiPractice: 'AI Interview', student: 'engineering student',
  },
  tracks: ['software', 'data_ai', 'core_engineering', 'electronics', 'design', 'product', 'analytics', 'consulting', 'research', 'higher_studies', 'government'],
  rounds: ['shortlist', 'coding_test', 'aptitude', 'technical', 'group_discussion', 'hr', 'final'],
  sessions: ['technical_interview', 'mock_interview', 'resume_review', 'exam_guidance', 'general_qa'],
  practice: ['whiteboard', 'gd'],
  contests: ['hackathon', 'coding', 'robotics', 'product', 'research', 'general'],
  exams: ['GATE', 'GRE', 'CAT', 'IES', 'ISRO and DRDO'],
  terms: semesters(8),
  without: [],
  ai: {
    interviewer: 'a senior engineer who interviews every week, calm and exacting, and who cares more about how someone reasons than whether they remember',
    recruiter: 'a hiring engineer who has read thousands of student CVs for software, data and core engineering roles in India',
    evidence: 'what was built, with what, how well it worked, and which part was theirs: speed, scale, accuracy, load, users',
  },
  examples: {
    bio: 'Second year, electronics. Like building things more than reading about them. Looking for a first internship.',
    seniorBio: 'Final year, computer science. Interned at a payments company. Happy to run a coding interview.',
    ask: 'Preparing for backend roles. I freeze when someone watches me solve a graph problem.',
    opening: 'Someone who has built one thing properly and can explain every choice in it.',
    employer: 'Infosys', role: 'Software engineering intern',
    hostNote: 'Bring one project you can explain to the last line. I will ask why, a lot.',
    room: 'Graphs and trees before the coding round', society: 'Robotics Club: electronics lead',
  },
};
