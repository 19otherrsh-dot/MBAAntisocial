import { ARTS } from './arts';
import { semesters } from './semesters';
import type { Portal } from './types';

/** For every field without a portal of its own yet. Nobody is turned away for what they study. */
export const GENERAL: Portal = {
  ...ARTS,
  id: 'general', name: 'Another field', short: 'Other fields', colour: '#475064',
  promise: 'Whatever you study, your campus is here.',
  forWhom: 'For agriculture, education, design, hotel management, aviation, sport, fine arts and everything else.',
  highlights: [
    { title: 'Everything your campus shares', body: 'The feed, study rooms, notes, messages and the alumni who came before you.' },
    { title: 'Practice that works for any field', body: 'Interviews, discussions and debates, with seniors, classmates or the AI.' },
    { title: 'Your field next', body: 'When enough people from one field join, it gets a portal of its own.' },
  ],
  courses: [{ name: 'Three-year degree', years: 3 }, { name: 'Four-year degree', years: 4 }, { name: 'Five-year degree', years: 5 }, { name: 'Master’s degree', years: 2 }, { name: 'Diploma', years: 2 }, { name: 'Certificate', years: 1 }],
  departments: ['Agriculture', 'Education', 'Design', 'Hotel management', 'Aviation', 'Physical education', 'Fine arts', 'Library science', 'Social work'],
  words: { ...ARTS.words, student: 'student' },
  tracks: ['own_business', 'government', 'teaching', 'media', 'marketing', 'hr', 'design', 'operations', 'finance', 'research', 'higher_studies'],
  contests: ['debate', 'quiz', 'cultural', 'research', 'general'],
  exams: ['UPSC', 'SSC', 'Bank PO', 'UGC NET', 'CTET', 'CUET PG', 'CAT'],
  terms: semesters(10),
  examples: {
    ...ARTS.examples,
    bio: 'First year, hotel management. Better at people than at paperwork. Looking for a place to intern.',
    seniorBio: 'Final year. Two internships behind me, and happy to say what I wish I had known.',
    ask: 'First interview, and I do not know how to describe what I study to someone who has never heard of it.',
  },
};
