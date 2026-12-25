import type { Portal } from './types';

export const MANAGEMENT: Portal = {
  id: 'management', name: 'Management', short: 'Management', colour: '#5b4bff',
  promise: 'Summers, finals, and everything the group chats lose.',
  forWhom: 'For MBA, PGDM and BBA students.',
  highlights: [
    { title: 'Mocks with seniors who have been through it', body: 'Personal interviews, group discussions and cases, with a rubric both sides fill in.' },
    { title: 'Your placement season on one page', body: 'Company visits, deadlines, rounds, and what each panel asked last year.' },
    { title: 'Case practice with classmates', body: 'A topic or a case, a clock, and honest marks from each other.' },
  ],
  courses: [{ name: 'MBA', years: 2 }, { name: 'PGDM', years: 2 }, { name: 'BBA', years: 3 }, { name: 'Integrated MBA', years: 5 }],
  departments: ['Finance', 'Marketing', 'Operations', 'Human resources', 'Strategy', 'Analytics', 'International business'],
  seniorFrom: 2,
  words: {
    careers: 'Placements', employer: 'Company', anEmployer: 'a company', employers: 'Companies', contests: 'Competitions', contestsHint: 'Case comps worth entering',
    mocks: 'Mock Prep', mocksHint: 'Book a senior for a mock', aiPractice: 'AI Interview', student: 'management student',
  },
  tracks: ['consulting', 'product', 'marketing', 'finance', 'operations', 'analytics', 'general_management', 'hr'],
  rounds: ['shortlist', 'aptitude', 'group_discussion', 'case', 'technical', 'hr', 'final'],
  sessions: ['mock_interview', 'mock_gd', 'resume_review', 'general_qa'],
  practice: ['gd', 'case'],
  contests: ['consulting', 'marketing', 'finance', 'operations', 'product', 'sustainability', 'general'],
  exams: ['CFA', 'FRM', 'GMAT', 'UGC NET'],
  terms: ['Term I', 'Term II', 'Term III', 'Term IV', 'Term V', 'Term VI'],
  without: [],
  ai: {
    interviewer: 'a sharp, slightly dry alumni interviewer from a top firm',
    recruiter: 'a recruiter who has screened ten thousand management CVs for consulting, finance and product roles in India',
    evidence: 'impact with a number: revenue, cost, time saved, the size of a team',
  },
  examples: {
    bio: 'First year, engineering background, trying to work out whether consulting is for me.',
    seniorBio: 'Second year, finance major. Summers at a bank. Will be honest about your resume.',
    ask: "Targeting consulting. Struggle with structuring guesstimates and the 'why MBA' answer.",
    opening: 'Someone who likes plans, and likes changing them even more.',
    employer: 'Bain & Company', role: 'Associate Consultant, summer internship',
    hostNote: 'Bring a CV you have actually sent somewhere. I will push on the story.',
    room: 'Guesstimate practice before Bain', society: 'Consulting Club: research associate',
  },
};
