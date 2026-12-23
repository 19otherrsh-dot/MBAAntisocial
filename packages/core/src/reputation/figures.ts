import InterviewSlot from '../models/InterviewSlot';
import MentoringProgramme from '../models/MentoringProgramme';
import MentorOffer from '../models/MentorOffer';
import { ReferralRequest } from '../models/Referral';

/** How much a college's alumni have done for its students. Counts only, never who. */
export async function helpFigures(campus: string) {
  const [mentors, sessions, programmes, referred, offers] = await Promise.all([
    MentorOffer.countDocuments({ campus, active: true }),
    InterviewSlot.countDocuments({ campus, origin: 'office_hours', status: 'completed' }),
    MentoringProgramme.countDocuments({ campus, startedAt: { $exists: true } }),
    ReferralRequest.countDocuments({ campus, referredAt: { $exists: true } }),
    ReferralRequest.countDocuments({ campus, status: 'offer' }),
  ]);
  return { mentors, sessions, programmes, referred, offers };
}
