import { semesters } from './semesters';
import type { Portal } from './types';

export const ARTS: Portal = {
  id: 'arts', name: 'Commerce, arts and science', short: 'Commerce, arts, science', colour: '#a02f6f',
  promise: 'A degree opens many doors. See which ones people walked through.',
  forWhom: 'For B.Com, BA, B.Sc, M.Com, MA and M.Sc students, and anyone doing CA, CS or CMA beside a degree.',
  highlights: [
    { title: 'Find out what people actually did', body: 'Seniors and alumni from your subject, and how they got from there to here.' },
    { title: 'Exams beside your degree', body: 'CA, CUET PG, IIT JAM, banking, SSC and UPSC: revision, deadlines, and someone who has passed.' },
    { title: 'First internships', body: 'Where people from your college went, whom they wrote to, and what they were asked.' },
  ],
  courses: [
    { name: 'B.Com', years: 3 }, { name: 'BA', years: 3 }, { name: 'B.Sc', years: 3 }, { name: 'Four-year degree with honours', years: 4 },
    { name: 'M.Com', years: 2 }, { name: 'MA', years: 2 }, { name: 'M.Sc', years: 2 }, { name: 'Integrated M.Sc', years: 5 },
  ],
  departments: [
    'Commerce and accounts', 'Economics', 'English', 'Hindi and Indian languages', 'History', 'Political science', 'Psychology', 'Sociology', 'Geography',
    'Mathematics', 'Statistics', 'Physics', 'Chemistry', 'Life sciences', 'Media and communication',
  ],
  seniorFrom: 3,
  words: {
    careers: 'Internships and careers', employer: 'Organisation', anEmployer: 'an organisation', employers: 'Organisations', contests: 'Competitions', contestsHint: 'Debates, quizzes, papers and festivals',
    mocks: 'Mock Prep', mocksHint: 'Book a senior for a mock or advice', aiPractice: 'AI Interview', student: 'student of commerce, arts or science',
  },
  tracks: ['accounting', 'banking', 'finance', 'government', 'teaching', 'media', 'marketing', 'hr', 'analytics', 'design', 'research', 'higher_studies', 'own_business'],
  rounds: ['shortlist', 'aptitude', 'written_exam', 'group_discussion', 'technical', 'hr', 'final'],
  sessions: ['mock_interview', 'mock_gd', 'resume_review', 'exam_guidance', 'general_qa'],
  practice: ['debate', 'gd'],
  contests: ['debate', 'quiz', 'cultural', 'research', 'finance', 'marketing', 'general'],
  exams: ['CA', 'CS', 'CMA', 'CUET PG', 'IIT JAM', 'UPSC', 'SSC', 'Bank PO', 'UGC NET', 'CAT'],
  terms: semesters(8),
  without: [],
  ai: {
    interviewer: 'a warm but thorough interviewer who has hired many people straight out of college',
    recruiter: 'a recruiter who hires graduates from every subject for first jobs and internships in India',
    evidence: 'what they did in internships, societies, projects and part-time work, how much of it, and what came of it',
  },
  examples: {
    bio: 'Second year, B.Com. Doing CA Foundation on the side and wondering if I sleep enough.',
    seniorBio: 'Final year, economics. Two research internships. Can help with applications for a master’s.',
    ask: 'First interview ever, for a bank internship. I do not know what to say about having no experience.',
    opening: 'Someone curious who writes well and finishes what they start.',
    employer: 'State Bank of India', role: 'Research intern',
    hostNote: 'Tell me what you have really done, however small. We will find the story in it.',
    room: 'Statistics revision before finals', society: 'Debating Society: event team',
  },
};
