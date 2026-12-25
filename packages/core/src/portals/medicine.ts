import type { Portal } from './types';

export const MEDICINE: Portal = {
  id: 'medicine', name: 'Medicine and health', short: 'Medicine', colour: '#00737f',
  promise: 'For the years when the syllabus never sleeps.',
  forWhom: 'For MBBS, BDS, AYUSH, nursing, pharmacy, physiotherapy and allied health students.',
  highlights: [
    { title: 'Vivas and case presentations, rehearsed', body: 'Present an invented case to seniors or classmates, and be asked what the examiner will ask.' },
    { title: 'Revision built for forgetting', body: 'Flashcards that come back just before they fade, shared by your batch.' },
    { title: 'Seniors on what comes next', body: 'NEET PG, INI-CET, internship postings and residency, from people who have just done it.' },
  ],
  courses: [
    { name: 'MBBS', years: 5 }, { name: 'BDS', years: 5 }, { name: 'BAMS', years: 5 }, { name: 'BHMS', years: 5 }, { name: 'B.Sc Nursing', years: 4 },
    { name: 'B.Pharm', years: 4 }, { name: 'Pharm.D', years: 6 }, { name: 'BPT', years: 4 }, { name: 'Allied health', years: 4 }, { name: 'MD or MS', years: 3 }, { name: 'MPH', years: 2 },
  ],
  departments: [
    'Pre-clinical', 'Para-clinical', 'General medicine', 'Surgery', 'Obstetrics and gynaecology', 'Paediatrics', 'Orthopaedics', 'Psychiatry',
    'Community medicine', 'Dentistry', 'Nursing', 'Pharmacy', 'Physiotherapy',
  ],
  seniorFrom: 3,
  words: {
    careers: 'Postings and careers', employer: 'Hospital', anEmployer: 'a hospital', employers: 'Hospitals', contests: 'Quizzes and conferences', contestsHint: 'Quizzes, conferences and paper calls',
    mocks: 'Mock Vivas', mocksHint: 'Book a senior for a viva', aiPractice: 'AI Viva', student: 'student of medicine and health',
  },
  tracks: ['clinical', 'surgery', 'diagnostics', 'community_health', 'nursing', 'pharmacy', 'allied_health', 'hospital_admin', 'research', 'higher_studies'],
  rounds: ['shortlist', 'written_exam', 'viva', 'practical', 'counselling', 'hr', 'final'],
  sessions: ['viva', 'exam_guidance', 'resume_review', 'general_qa'],
  practice: ['case_presentation', 'gd'],
  contests: ['quiz', 'research', 'general'],
  exams: ['NEET PG', 'INI-CET', 'FMGE', 'NExT', 'GPAT', 'NORCET', 'USMLE', 'PLAB'],
  terms: ['First year', 'Second year', 'Third year, part one', 'Third year, part two', 'Final year', 'Internship'],
  without: ['/offer-intel'],
  careful: 'Never write anything about a real patient: no name, no photo, no dates, nothing that could tell someone who it is. Make the case up.',
  ai: {
    interviewer: 'an examiner at a university viva: courteous, thorough, and quick to ask why',
    recruiter: 'a consultant who shortlists for house jobs, residencies and hospital posts in India',
    evidence: 'postings, procedures done and under whose supervision, audits, papers and teaching, stated exactly and never inflated',
    limits: 'This is exam practice with invented cases. Never advise on a real person’s symptoms, treatment or doses. If the student describes what sounds like a real patient, or themselves, stop, say that you cannot help with that, and tell them to speak to their supervisor or a doctor.',
  },
  examples: {
    bio: 'Second professional year. Pathology by day, flashcards by night. Leaning towards paediatrics, so far.',
    seniorBio: 'Intern. Sat NEET PG last year and will tell you honestly what I would do differently.',
    ask: 'Medicine viva in three weeks. I know the answers and lose them when I am asked to classify.',
    opening: 'Someone steady, who writes clear notes and asks when unsure.',
    employer: 'District Hospital, Pune', role: 'House officer, general medicine',
    hostNote: 'Read the case the night before. I will ask what an examiner would.',
    room: 'Pathology revision before internals', society: 'Student research group: data collection',
  },
};
