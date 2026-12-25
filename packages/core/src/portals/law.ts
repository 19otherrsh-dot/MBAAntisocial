import { semesters } from './semesters';
import type { Portal } from './types';

export const LAW: Portal = {
  id: 'law', name: 'Law', short: 'Law', colour: '#7c4a10',
  promise: 'Moots, internships, and the seniors who have the good notes.',
  forWhom: 'For BA LLB, BBA LLB, LLB and LLM students.',
  highlights: [
    { title: 'Moots before the moot', body: 'Argue a short problem against your classmates, with a bench that interrupts.' },
    { title: 'Internships, one after another', body: 'Chambers, firms, courts and NGOs, with who to write to and what they asked.' },
    { title: 'Judiciary, CLAT PG and the bar', body: 'Revision that sticks, and people who have passed to ask.' },
  ],
  courses: [{ name: 'BA LLB', years: 5 }, { name: 'BBA LLB', years: 5 }, { name: 'B.Com LLB', years: 5 }, { name: 'LLB', years: 3 }, { name: 'LLM', years: 1 }],
  departments: ['Constitutional law', 'Criminal law', 'Corporate law', 'Intellectual property', 'International law', 'Tax', 'Labour and family law'],
  seniorFrom: 3,
  words: {
    careers: 'Internships and careers', employer: 'Firm or chamber', anEmployer: 'a firm or chamber', employers: 'Firms and chambers', contests: 'Moots and competitions', contestsHint: 'Moots, debates and paper calls',
    mocks: 'Mock Prep', mocksHint: 'Book a senior for a moot or an interview', aiPractice: 'AI Interview', student: 'law student',
  },
  tracks: ['litigation', 'corporate_law', 'in_house', 'judiciary', 'policy', 'ip_law', 'research', 'higher_studies', 'government'],
  rounds: ['shortlist', 'drafting_test', 'written_exam', 'technical', 'hr', 'final'],
  sessions: ['moot', 'mock_interview', 'resume_review', 'exam_guidance', 'general_qa'],
  practice: ['moot', 'debate', 'gd'],
  contests: ['moot', 'debate', 'research', 'general'],
  exams: ['Judicial services', 'CLAT PG', 'AIBE', 'UGC NET', 'UPSC'],
  terms: semesters(10),
  without: [],
  careful: 'Never write about a real client or a matter you worked on that is not public.',
  ai: {
    interviewer: 'a partner who came up through litigation: polite, precise, and unwilling to let a loose word pass',
    recruiter: 'a partner who reads internship and associate applications for chambers and law firms in India',
    evidence: 'research done and what it was used for, drafts, moots with the result and the role, publications with the citation',
    limits: 'This is practice with invented facts. Do not give legal advice on a real dispute. If the student seems to be asking about one, say so and suggest their college’s legal aid clinic.',
  },
  examples: {
    bio: 'Third year, BA LLB. Moots in winter, internships in summer. Undecided between the court and a firm.',
    seniorBio: 'Fifth year. Interned with a senior counsel and at two firms. Will mark up your writing sample.',
    ask: 'First moot. I can write the memorial and lose my place when the bench interrupts.',
    opening: 'Someone who reads the whole judgment, and says so when they have not.',
    employer: 'A senior counsel’s chamber', role: 'Four-week internship',
    hostNote: 'Bring a writing sample. I will mark it up in front of you.',
    room: 'Contract law before the internals', society: 'Moot Court Society: researcher',
  },
};
